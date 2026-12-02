// =============================================================================
// E2E Fase 7: la lógica REAL del firmware (sjm_core, compilada para el PC)
// → función ingest-measurement → base real. Prueba el formato exacto que
// enviará el ESP32, la cola en archivo y las decisiones ante cada respuesta.
// Requiere fase7_setup.sql y la herramienta compilada (ver docs/ESP32.md):
//   SJM_TOOL=/ruta/sjm_tool node supabase/tests/e2e/fase7_firmware.mjs
// Limpieza: fase7_cleanup.sql.
// =============================================================================
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const env = Object.fromEntries(readFileSync('.env.production', 'utf8').split('\n')
  .filter((l) => /^VITE_/.test(l)).map((l) => l.split('=').map((s) => s.trim())));
const URL = env.VITE_SUPABASE_URL, ANON = env.VITE_SUPABASE_ANON_KEY;
const TOOL = process.env.SJM_TOOL;
const R = [];
const ck = (n, ok, d = '') => R.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`);
const tool = (args, input) => execFileSync(TOOL, args, { input: input ?? '', encoding: 'utf8' }).trim();
const Q = join(mkdtempSync(join(tmpdir(), 'sjm-fw-')), 'queue.jsonl');

async function send(code, key, batch = 48) {
  const payload = tool(['payload', Q, String(batch)]);
  const res = await fetch(`${URL}/functions/v1/ingest-measurement`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Device-Code': code, 'X-Device-Key': key }, body: payload,
  });
  const body = await res.text();
  const [action, removed, left] = tool(['ack', Q, String(res.status), String(batch)], body).split(' ');
  return { status: res.status, body, action, removed: +removed, left: +left, payload };
}

const resp = createClient(URL, ANON, { auth: { persistSession: false } });
await resp.auth.signInWithPassword({ email: 'e2e-resp@example.invalid', password: 'E2e-Prueba-2026' });
const { data: st } = await resp.rpc('get_manageable_stations');
const { data: created } = await resp.rpc('device_create', {
  p_station_id: st[0].id, p_device_code: 'E2E-FW', p_name: 'Firmware E2E',
  p_sensor_configuration: { precipitation: { ml_per_tip: 10, funnel_area_cm2: 109.29, pulses_per_tip: 2 }, temperature: { sensor: 'DHT11', shielded: false } },
});
const { device_code: code, secret: key, device_id: devId } = created[0];

// Encendido hace 3 h 20 min: 1 intervalo parcial + 3 horas completas; 2 vuelcos = 4 pulsos, etc.
const now = Math.floor(Date.now() / 1000);
const boot = now - 3 * 3600 - 20 * 60;
const n = +tool(['fill', Q, String(boot), String(now), '4,0,6,2']);
ck('F1 la lógica del firmware cierra 1 intervalo parcial y las horas completas', n === 3 || n === 4, n);

let r = await send(code, 'x'.repeat(32));
ck('F2 clave incorrecta → el firmware conserva toda la cola (ConfigError)', r.status === 401 && r.action === 'ConfigError' && r.left === n, r);

r = await send(code, key);
const results = JSON.parse(r.body).results ?? [];
ck('F3 el servidor acepta el formato exacto del firmware', r.status === 200 && results.every((x) => x.status === 'accepted'), r.body);
ck('F4 el firmware quita de la cola solo lo respondido y queda vacía', r.action === 'RemoveAnswered' && r.removed === n && r.left === 0, r);

// Reinicio con la misma cola (se reconstruye igual): no duplica
tool(['fill', Q, String(boot), String(now), '4,0,6,2']);
r = await send(code, key);
ck('F5 reenvío tras reinicio → duplicate y se vacía la cola', JSON.parse(r.body).results.every((x) => x.status === 'duplicate') && r.left === 0, r.body);

const { data: meas } = await resp.from('measurements')
  .select('period_start, period_end, value, variable_type, validation_status, time_quality')
  .eq('device_id', devId).order('period_start');
const pr = (meas ?? []).filter((m) => m.variable_type === 'precipitation');
ck('F6 mm calculados con 2 pulsos/vuelco: 4 pulsos = 2 vuelcos = 1,83 mm', pr.length === n && Math.abs(pr[0].value - 1.83) < 0.01, meas);
ck('F7 intervalos consecutivos sin superposición (ninguno marcado para revisión)', (meas ?? []).every((m) => m.validation_status !== 'flagged'), meas);
ck('F8 temperatura sin abrigo NO se publica', (meas ?? []).every((m) => m.variable_type !== 'temperature'), meas);
ck('F9 hora marcada como NTP', (meas ?? []).every((m) => m.time_quality === 'ntp'), meas);

const { data: ev } = await resp.from('device_events').select('event_type, metadata').eq('device_id', devId).eq('event_type', 'ingest').limit(1);
ck('F10 firmware sjm-1.0.0, señal y temperatura/humedad quedan como datos técnicos',
  ev?.[0]?.metadata?.firmware === 'sjm-1.0.0' && ev[0].metadata.rssi === -61 && Array.isArray(ev[0].metadata.environment), ev);

// 413: más de 32 KB
for (let i = 0; i < 30; i++) tool(['fill', Q, String(boot + 400 * 3600 + i * 3600 * 10), String(boot + 400 * 3600 + i * 3600 * 10 + 3 * 3600), '1,1,1,1']);
const big = tool(['payload', Q, '48']);
ck('F11 (control) un lote lleno de 48 lecturas cabe en el límite de 32 KB', Buffer.byteLength(big) < 32 * 1024, Buffer.byteLength(big));

console.log(R.join('\n'));
console.log(`Total: ${R.length} · Fallidas: ${R.filter((x) => x.startsWith('FAIL')).length}`);
