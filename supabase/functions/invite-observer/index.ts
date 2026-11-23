// =============================================================================
// Edge Function: invite-observer  (PROMPT §4.2)
// POST /functions/v1/invite-observer
// Body: { email: string, full_name?: string, station_ids: string[], redirect_to?: string }
//
// 1. Verifica que quien llama sea ADMINISTRADOR ACTIVO (con su propio JWT).
// 2. Valida estaciones (existen y están activas).
// 3. Invita por correo con auth.admin.inviteUserByEmail (service_role, solo aquí).
//    El perfil nace como observer/invited por trigger en la BD.
// 4. Crea las asignaciones CON EL JWT DEL ADMIN → la BD registra assigned_by
//    y la bitácora con su identidad.
// 5. Registra 'user.invited' en audit_logs.
// =============================================================================
import { createClient } from 'npm:@supabase/supabase-js@2.49.8';
import { z } from 'npm:zod@3.25.28';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const BodySchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido').max(254),
  full_name: z.string().trim().min(2).max(120).optional(),
  station_ids: z.array(z.string().uuid()).min(1, 'Debe asignar al menos una estación').max(20),
  redirect_to: z.string().url().optional(),
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) return json({ error: 'No autenticado' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  // Cliente con la identidad de quien llama (RLS aplica).
  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await asCaller.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Sesión inválida o expirada' }, 401);
  const caller = userData.user;

  const { data: profile } = await asCaller
    .from('profiles')
    .select('role, account_status')
    .eq('id', caller.id)
    .single();
  if (!profile || profile.role !== 'admin' || profile.account_status !== 'active') {
    return json({ error: 'Solo la administración puede invitar observadores' }, 403);
  }

  let body: z.infer<typeof BodySchema>;
  try {
    body = BodySchema.parse(await req.json());
  } catch (e) {
    const msg = e instanceof z.ZodError ? e.issues.map((i) => i.message).join('; ') : 'Solicitud inválida';
    return json({ error: msg }, 400);
  }

  // Estaciones válidas y activas
  const stationIds = [...new Set(body.station_ids)];
  const { data: stations, error: stErr } = await asCaller
    .from('stations')
    .select('id, is_active, status')
    .in('id', stationIds);
  if (stErr) return json({ error: 'No fue posible verificar las estaciones' }, 500);
  const valid = (stations ?? []).filter((s) => s.is_active && s.status !== 'retired');
  if (valid.length !== stationIds.length) {
    return json({ error: 'Una o más estaciones no existen o no están activas' }, 400);
  }

  // Invitación (requiere service_role; nunca sale de esta función).
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(body.email, {
    data: body.full_name ? { full_name: body.full_name } : undefined,
    redirectTo: body.redirect_to,
  });
  if (invErr || !invited.user) {
    const already = /already|registered|exists/i.test(invErr?.message ?? '');
    return json(
      { error: already ? 'Ese correo ya tiene una cuenta. Gestione sus estaciones desde la lista.' : 'No fue posible enviar la invitación' },
      already ? 409 : 502,
    );
  }
  const newUserId = invited.user.id;

  // Asignaciones con la identidad del administrador (auditoría correcta).
  const { error: asgErr } = await asCaller
    .from('station_assignments')
    .insert(stationIds.map((station_id) => ({ user_id: newUserId, station_id })));

  await admin.from('audit_logs').insert({
    actor_id: caller.id,
    action: 'user.invited',
    entity_type: 'profile',
    entity_id: newUserId,
    metadata: { station_ids: stationIds, assignments_ok: !asgErr },
  });

  if (asgErr) {
    return json(
      { user_id: newUserId, warning: 'Invitación enviada, pero no se pudieron crear las asignaciones. Asígnelas desde la lista.' },
      207,
    );
  }
  return json({ user_id: newUserId, stations: stationIds.length }, 201);
});
