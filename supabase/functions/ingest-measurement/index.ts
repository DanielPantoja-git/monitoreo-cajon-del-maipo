// =============================================================================
// Edge Function: ingest-measurement  (PROMPT §13.4–13.5, Fase 7)
// POST /functions/v1/ingest-measurement
//
// La usan los nodos ESP32. NO usa sesión de persona: se despliega con
// verify_jwt = false y el nodo se identifica con su propia credencial:
//   X-Device-Code: SGB-01
//   X-Device-Key:  <clave de 32 caracteres entregada una sola vez>
//
// Body: { time_quality, firmware?, rssi?, uptime_s?, boot_count?,
//         readings: [{ message_id, period_start, period_end, pulses?,
//                      temperature_c?, humidity_pct? }] }   (máx. 48)
//
// 1. Valida forma y tamaño con Zod (rechaza antes de tocar la base).
// 2. Llama a public.device_ingest, que verifica la clave (SHA-256), que el
//    dispositivo y su estación estén activos, convierte pulsos a mm con la
//    calibración guardada y aplica idempotencia por message_id.
// 3. Responde por lectura: accepted | duplicate | rejected | event_only.
//    El nodo borra de su cola todo lo que NO sea un error de red/servidor.
//
// La service_role vive SOLO aquí (inyectada por Supabase); nunca en el firmware.
// =============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import { z } from 'npm:zod@4.6.7';

const MAX_BODY_BYTES = 32 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/**
 * Lee el cuerpo por partes con un límite. Si lo supera, sigue leyendo y
 * DESCARTANDO hasta 1 MB (para que el intercambio HTTP termine limpio) y
 * devuelve null; sobre 1 MB cancela la subida.
 * Antes se respondía 413 sin leer el cuerpo: la conexión quedaba a medio
 * usar y el siguiente envío por la misma conexión se colgaba (prueba E2E E8).
 */
const DRAIN_MAX = 1024 * 1024;
async function readLimited(req: Request, limit: number): Promise<string | null> {
  if (!req.body) return '';
  if (Number(req.headers.get('content-length') ?? '0') > DRAIN_MAX) {
    await req.body.cancel().catch(() => {});
    return null;
  }
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > DRAIN_MAX) { await reader.cancel().catch(() => {}); return null; }
    if (size <= limit) chunks.push(value);
  }
  if (size > limit) return null;
  const all = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { all.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(all);
}

// Valor de sensor fuera de rango físico → se descarta ESE valor (no la lectura).
const sensor = (min: number, max: number) =>
  z.number().finite().optional().nullable().transform((v) => (v == null || v < min || v > max ? undefined : v));

const isoWithZone = z
  .string()
  .max(40)
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/, 'Fecha ISO con zona horaria');

const Reading = z.object({
  message_id: z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/),
  period_start: isoWithZone,
  period_end: isoWithZone,
  pulses: z.number().int().min(0).max(10000).optional(),
  temperature_c: sensor(-40, 60),
  humidity_pct: sensor(0, 100),
});

const Body = z.object({
  time_quality: z.enum(['ntp', 'rtc', 'estimated', 'unknown']).default('unknown'),
  firmware: z.string().max(32).optional(),
  rssi: z.number().int().min(-127).max(0).optional(),
  uptime_s: z.number().int().min(0).optional(),
  boot_count: z.number().int().min(0).optional(),
  readings: z.array(Reading).max(48),
});

const STATUS: Record<string, number> = {
  unauthorized: 401,
  device_inactive: 403,
  station_inactive: 409,
  invalid_payload: 400,
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    await readLimited(req, 0);
    return json({ ok: false, error: 'method_not_allowed' }, 405);
  }

  const code = req.headers.get('x-device-code')?.trim() ?? '';
  const key = req.headers.get('x-device-key')?.trim() ?? '';
  if (!/^[A-Za-z0-9-]{3,32}$/.test(code) || key.length < 16 || key.length > 128) {
    await readLimited(req, 0); // toda respuesta consume el cuerpo (ver readLimited)
    return json({ ok: false, error: 'unauthorized' }, 401);
  }

  const raw = await readLimited(req, MAX_BODY_BYTES);
  if (raw === null) return json({ ok: false, error: 'payload_too_large' }, 413);

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(raw));
  } catch (e) {
    const detail = e instanceof z.ZodError ? e.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`) : ['JSON inválido'];
    return json({ ok: false, error: 'invalid_payload', detail }, 400);
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.rpc('device_ingest', { p_device_code: code, p_secret: key, p_payload: body });
  if (error) {
    console.error('device_ingest', error.code, error.message);
    return json({ ok: false, error: 'server_error' }, 500); // el nodo reintenta más tarde
  }
  const result = data as { ok: boolean; error?: string };
  if (!result.ok) return json(result, STATUS[result.error ?? ''] ?? 400);
  return json(result, 200);
});
