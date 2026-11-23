// =============================================================================
// Edge Function: moderate-observation  (PROMPT §10, §11.1)
// POST /functions/v1/moderate-observation
// Body: { observation_id: uuid, status: moderation_status, reason: string, publish_photo?: boolean }
//
// 1. Verifica que quien llama sea ADMINISTRADOR ACTIVO.
// 2. Si se publica con foto: descarga el original PRIVADO y VERIFICA en el
//    servidor que no contenga EXIF/XMP/IPTC (GPS). Solo entonces copia la foto
//    al bucket público. Si conserva metadatos, NO se publica la foto.
// 3. Aplica la moderación con el JWT del admin (RPC auditada, motivo obligatorio).
// 4. Si la observación deja de estar publicada, retira la copia pública.
// =============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.49.8';
import { z } from 'npm:zod@3.25.28';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const PUBLISHED = new Set(['published_unverified', 'verified']);
const Body = z.object({
  observation_id: z.string().uuid(),
  status: z.enum(['pending_review', 'needs_clarification', 'published_unverified', 'verified', 'rejected', 'marked_incorrect']),
  reason: z.string().trim().min(3, 'Indique el motivo').max(1000),
  publish_photo: z.boolean().optional(),
});

/** Recorre los segmentos JPEG y detecta APP1 (EXIF/XMP) o APP13 (IPTC). */
function findJpegMetadata(bytes: Uint8Array): string[] {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return ['no es JPEG'];
  const found: string[] = [];
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) break;
    const marker = bytes[i + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1) {
      const sig = String.fromCharCode(...bytes.slice(i + 4, i + 10));
      found.push(sig.startsWith('Exif') ? 'EXIF' : 'XMP');
    } else if (marker === 0xed) found.push('IPTC');
    i += 2 + len;
  }
  return found;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return json({ error: 'No autenticado' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u } = await asCaller.auth.getUser();
  if (!u.user) return json({ error: 'Sesión inválida o expirada' }, 401);
  const { data: profile } = await asCaller.from('profiles').select('role, account_status').eq('id', u.user.id).single();
  if (profile?.role !== 'admin' || profile.account_status !== 'active')
    return json({ error: 'Solo la administración puede moderar' }, 403);

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e) {
    return json({ error: e instanceof z.ZodError ? e.issues.map((i) => i.message).join('; ') : 'Solicitud inválida' }, 400);
  }

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: obs, error: obsErr } = await admin
    .from('observations')
    .select('id, photo_path, public_photo_path')
    .eq('id', body.observation_id)
    .single();
  if (obsErr || !obs) return json({ error: 'Observación no encontrada' }, 404);

  const willPublish = PUBLISHED.has(body.status);
  let publicPath: string | null = null;
  let photoNote: string | null = null;

  if (willPublish && body.publish_photo && obs.photo_path) {
    const { data: file, error: dlErr } = await admin.storage.from('photos-original').download(obs.photo_path);
    if (dlErr || !file) return json({ error: 'No fue posible leer la fotografía original' }, 502);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const meta = findJpegMetadata(bytes);
    if (meta.length) {
      // No se publica una foto con metadatos (posible ubicación de una vivienda).
      photoNote = `La foto no se publicó: conserva metadatos (${meta.join(', ')}).`;
    } else {
      publicPath = `${obs.id}.jpg`;
      const { error: upErr } = await admin.storage
        .from('photos-public')
        .upload(publicPath, bytes, { contentType: 'image/jpeg', upsert: true });
      if (upErr) return json({ error: 'No fue posible publicar la fotografía' }, 502);
    }
  }

  // Moderación con la identidad del admin (bitácora y revisión con su nombre).
  // '' = sin foto pública (publicada sin foto, foto rechazada por metadatos o despublicada).
  const { error: rpcErr } = await asCaller.rpc('admin_moderate_observation', {
    p_observation_id: body.observation_id,
    p_status: body.status,
    p_reason: body.reason,
    p_public_photo_path: publicPath ?? '',
  });
  if (rpcErr) return json({ error: rpcErr.message }, 400);

  // Retirar la copia pública anterior si ya no corresponde.
  if (obs.public_photo_path && obs.public_photo_path !== publicPath) {
    await admin.storage.from('photos-public').remove([obs.public_photo_path]);
  }

  return json({ ok: true, public_photo_path: publicPath, note: photoNote });
});
