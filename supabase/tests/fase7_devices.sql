-- =============================================================================
-- PRUEBAS FASE 7 — Dispositivos ESP32 y responsables de estación
-- Ejecutar completo como postgres. Todo se REVIERTE al final con RAISE EXCEPTION
-- (el mensaje contiene el informe PASS/FAIL y no queda ningún dato).
-- =============================================================================
do $test$
declare
  adm  uuid := '00000000-0000-4000-8000-0000000000a7';
  mgr  uuid := '00000000-0000-4000-8000-0000000000b7';  -- responsable de SIM-04
  mgr2 uuid := '00000000-0000-4000-8000-0000000000c7';  -- responsable de SIM-01
  obs  uuid := '00000000-0000-4000-8000-0000000000d7';  -- observador de SIM-04, sin gestión
  s1 uuid; s4 uuid; dev uuid; simdev uuid;
  secret text; secret2 text; v text; j jsonb; n int; n2 int;
  r text[] := '{}';
  t0 timestamptz := date_trunc('hour', now()) - interval '3 hours';
begin
  execute $f$
    create function pg_temp.login(p uuid) returns void language sql as $b$
      select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true),
             set_config('role', 'authenticated', true);
    $b$;
    create function pg_temp.anon() returns void language sql as $b$
      select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
    $b$;
    create function pg_temp.service() returns void language sql as $b$
      select set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('role', 'service_role', true);
    $b$;
    create function pg_temp.reset() returns void language sql as $b$
      select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
    $b$;
    create function pg_temp.try(q text) returns text language plpgsql as $b$
    begin execute q; return 'OK';
    exception when others then return sqlstate || ': ' || sqlerrm; end $b$;
    create function pg_temp.ck(name text, ok boolean, detail text default '') returns text language sql as $b$
      select case when coalesce(ok, false) then 'PASS ' else 'FAIL ' end || name
             || case when coalesce(ok, false) then '' else ' → ' || coalesce(detail, 'null') end;
    $b$;
  $f$;

  -- ---------------------------------------------------------------- setup
  select id into s1 from public.stations where station_code = 'SIM-01';
  select id into s4 from public.stations where station_code = 'SIM-04';
  select id into simdev from public.devices where device_code = 'SIM-001';

  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
         'f7-' || right(u::text, 2) || '@example.invalid', now(), now()
  from unnest(array[adm, mgr, mgr2, obs]) u;
  update public.profiles set account_status = 'active' where id in (adm, mgr, mgr2, obs);
  update public.profiles set role = 'admin' where id = adm;
  insert into public.station_assignments (user_id, station_id, can_manage_devices)
  values (mgr, s4, true), (mgr2, s1, true), (obs, s4, false);

  -- ---------------------------------------------------------------- alta y permisos
  perform pg_temp.login(mgr);
  select d.device_id, d.secret into dev, secret
    from public.device_create(s4, 'sgb-01', 'Nodo San Gabriel',
      '{"precipitation":{"ml_per_tip":10,"funnel_area_cm2":109.29,"pulses_per_tip":1},"temperature":{"sensor":"DHT11","shielded":false}}', null) d;
  perform pg_temp.reset();
  r := r || pg_temp.ck('D1 responsable registra un dispositivo en SU estación y recibe la clave',
    dev is not null and char_length(secret) = 32
    and (select device_code from public.devices where id = dev) = 'SGB-01', coalesce(secret, 'sin clave'));

  perform pg_temp.login(mgr);
  v := pg_temp.try(format($q$select public.device_create(%L, 'OTRO-01', 'x', '{}', null)$q$, s1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D2 responsable NO registra en una estación ajena', v like '42501%', v);

  perform pg_temp.login(obs);
  v := pg_temp.try(format($q$select public.device_create(%L, 'OBS-01', 'x', '{}', null)$q$, s4));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D3 observador asignado sin permiso de gestión NO registra', v like '42501%', v);

  perform pg_temp.anon();
  v := pg_temp.try(format($q$select public.device_create(%L, 'ANON-01', 'x', '{}', null)$q$, s4));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D4 visitante no puede ejecutar device_create', v like '42501%', v);

  perform pg_temp.login(adm);
  v := pg_temp.try('select credential_hash from public.devices');
  perform pg_temp.reset();
  r := r || pg_temp.ck('D5 ni la administración puede leer credential_hash', v like '42501%', v);

  perform pg_temp.login(adm);
  v := pg_temp.try(format($q$update public.devices set is_active = false where id = %L$q$, dev));
  n := 0;
  if v = 'OK' then n := 1; end if;
  v := pg_temp.try(format($q$insert into public.devices (device_code, name, station_id) values ('X-99', 'x', %L)$q$, s4)) || ' / ' || v;
  perform pg_temp.reset();
  r := r || pg_temp.ck('D6 sin escritura directa a devices (solo RPC)', v like '42501%' and n = 0, v);

  r := r || pg_temp.ck('D7 se guarda solo el SHA-256 y la clave no aparece en ninguna tabla',
    (select credential_hash from public.devices where id = dev) = 'sha256:' || encode(extensions.digest(secret, 'sha256'), 'hex')
    and not exists (select 1 from public.device_events where metadata::text like '%' || secret || '%' or description like '%' || secret || '%')
    and not exists (select 1 from public.audit_logs where metadata::text like '%' || secret || '%' or metadata::text like '%sha256:%'));

  perform pg_temp.login(mgr);
  v := pg_temp.try(format($q$select public.device_update(%L, 'n', '{"precipitation":{"ml_per_tip":0,"funnel_area_cm2":100}}', null)$q$, dev))
    || ' | ' || pg_temp.try(format($q$select public.device_update(%L, 'n', '{"precipitation":{"ml_per_tip":10,"funnel_area_cm2":100,"pulses_per_tip":3}}', null)$q$, dev))
    || ' | ' || pg_temp.try(format($q$select public.device_update(%L, 'n', '{"precipitation":{"ml_per_tip":"diez","funnel_area_cm2":100}}', null)$q$, dev));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D8 calibración inválida rechazada (0 ml, 3 pulsos/vuelco, texto)',
    (select count(*) from regexp_matches(v, '22023', 'g')) = 3, v);

  perform pg_temp.login(mgr2);
  select count(*) into n from public.device_events where device_id = dev;
  v := pg_temp.try(format($q$select public.device_rotate_credential(%L)$q$, dev));
  perform pg_temp.reset();
  perform pg_temp.login(mgr);
  select count(*) into n2 from public.device_events where device_id = dev;
  perform pg_temp.reset();
  r := r || pg_temp.ck('D9 cada responsable ve y gestiona solo los suyos', n = 0 and n2 >= 1 and v like '42501%',
    format('ajeno ve %s, propio ve %s, rotar ajeno: %s', n, n2, v));

  perform pg_temp.login(adm);
  v := pg_temp.try(format($q$select public.device_ingest('SGB-01', %L, '{"readings":[]}')$q$, secret));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D10 ninguna sesión de persona puede llamar device_ingest (solo service_role)', v like '42501%', v);

  perform pg_temp.login(mgr);
  v := pg_temp.try(format($q$select public.device_rotate_credential(%L)$q$, simdev));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D11 los dispositivos simulados no se gestionan', v like '42501%', v);

  -- ---------------------------------------------------------------- ingesta
  perform pg_temp.service();
  j := public.device_ingest('SGB-01', 'clave-incorrecta', '{"readings":[]}');
  j := public.device_ingest('SGB-01', 'otra-incorrecta', '{"readings":[]}');
  v := public.device_ingest('NO-EXISTE', 'x', '{"readings":[]}')::text;
  perform pg_temp.reset();
  r := r || pg_temp.ck('I1 clave incorrecta y código inexistente reciben la MISMA respuesta',
    j = '{"ok":false,"error":"unauthorized"}'::jsonb and v::jsonb = j, v);
  r := r || pg_temp.ck('I2 intentos fallidos: máximo un evento por minuto',
    (select count(*) from public.device_events where device_id = dev and event_type = 'auth_failed') = 1);

  select count(*) into n from public.audit_logs where entity_type = 'device' and entity_id = dev::text;
  perform pg_temp.service();
  j := public.device_ingest('sgb-01', secret, jsonb_build_object(
    'time_quality', 'ntp', 'firmware', '1.0.0', 'rssi', -61,
    'readings', jsonb_build_array(
      jsonb_build_object('message_id', 'b1-0001', 'period_start', t0, 'period_end', t0 + interval '1 hour', 'pulses', 3, 'temperature_c', 14.2, 'humidity_pct', 71),
      jsonb_build_object('message_id', 'b1-0002', 'period_start', t0 + interval '1 hour', 'period_end', t0 + interval '2 hours', 'pulses', 0),
      jsonb_build_object('message_id', 'b1-0003', 'period_start', t0 + interval '2 hours', 'period_end', t0 + interval '1 hour', 'pulses', 1))));
  perform pg_temp.reset();
  r := r || pg_temp.ck('I3 lecturas válidas aceptadas y una inválida rechazada sin afectar a las demás',
    j -> 'results' -> 0 ->> 'status' = 'accepted' and j -> 'results' -> 1 ->> 'status' = 'accepted'
    and j -> 'results' -> 2 ->> 'status' = 'rejected', j::text);
  r := r || pg_temp.ck('I4 el SERVIDOR convierte pulsos a mm: 3 × 10 ml / 109,29 cm² × 10',
    (select value from public.measurements where device_id = dev and external_id = 'b1-0001:p') = round(300 / 109.29, 2)
    and (select measurement_status from public.measurements where device_id = dev and external_id = 'b1-0002:p') = 'zero',
    (select string_agg(external_id || '=' || coalesce(value::text, 'null'), ', ') from public.measurements where device_id = dev));
  r := r || pg_temp.ck('I5 origen automático, sin autor humano, hora NTP, intervalo y calibración registrados',
    (select bool_and(source = 'automatic' and observer_id is null and time_quality = 'ntp' and period_start is not null
                     and calibration_reference like '3 pulsos%' and received_at_server is not null)
       from public.measurements where device_id = dev and external_id = 'b1-0001:p'));
  r := r || pg_temp.ck('I6 temperatura SIN abrigo no se publica; queda con la humedad como dato técnico',
    not exists (select 1 from public.measurements where device_id = dev and variable_type = 'temperature')
    and exists (select 1 from public.device_events where device_id = dev and event_type = 'ingest'
                and metadata -> 'environment' -> 0 ->> 'humidity_pct' = '71'
                and metadata -> 'environment' -> 0 ->> 'temperature_c' = '14.2'));
  r := r || pg_temp.ck('I7 el contacto periódico actualiza last_seen sin llenar la bitácora de auditoría',
    (select last_seen_at is not null and time_quality = 'ntp' from public.devices where id = dev)
    and (select count(*) from public.audit_logs where entity_type = 'device' and entity_id = dev::text) = n);

  perform pg_temp.service();
  j := public.device_ingest('SGB-01', secret, jsonb_build_object('time_quality', 'ntp', 'readings', jsonb_build_array(
      jsonb_build_object('message_id', 'b1-0001', 'period_start', t0, 'period_end', t0 + interval '1 hour', 'pulses', 3))));
  perform pg_temp.reset();
  r := r || pg_temp.ck('I8 reenvío del mismo message_id: "duplicate" y sin duplicar',
    j -> 'results' -> 0 ->> 'status' = 'duplicate'
    and (select count(*) from public.measurements where device_id = dev and external_id = 'b1-0001:p') = 1, j::text);

  perform pg_temp.service();
  j := public.device_ingest('SGB-01', secret, jsonb_build_object('time_quality', 'ntp', 'readings', jsonb_build_array(
      jsonb_build_object('message_id', 'fut-1', 'period_start', now() + interval '1 hour', 'period_end', now() + interval '2 hours', 'pulses', 1))));
  v := public.device_ingest('SGB-01', secret, jsonb_build_object('time_quality', 'estimated', 'readings', jsonb_build_array(
      jsonb_build_object('message_id', 'fut-2', 'period_start', now() + interval '1 hour', 'period_end', now() + interval '2 hours', 'pulses', 1))))::text;
  perform pg_temp.reset();
  r := r || pg_temp.ck('I9 fecha futura: rechazada con hora NTP, aceptada (e identificada) con hora estimada',
    j -> 'results' -> 0 ->> 'status' = 'rejected' and v::jsonb -> 'results' -> 0 ->> 'status' = 'accepted', j::text || ' / ' || v);

  -- Recalibración: 2 pulsos por vuelco y sensor bajo abrigo.
  perform pg_temp.login(mgr);
  perform public.device_update(dev, 'Nodo San Gabriel',
    '{"precipitation":{"ml_per_tip":10,"funnel_area_cm2":109.29,"pulses_per_tip":2},"temperature":{"sensor":"SHT31","shelter":"Abrigo de platos","shielded":true}}', null);
  perform pg_temp.reset();
  perform pg_temp.service();
  j := public.device_ingest('SGB-01', secret, jsonb_build_object('time_quality', 'ntp', 'readings', jsonb_build_array(
      jsonb_build_object('message_id', 'b2-0001', 'period_start', t0 - interval '1 hour', 'period_end', t0, 'pulses', 4, 'temperature_c', 9.87))));
  perform pg_temp.reset();
  r := r || pg_temp.ck('I10 recalibrar sin reinstalar firmware: 4 pulsos con 2/vuelco = 2 vuelcos',
    (select value from public.measurements where device_id = dev and external_id = 'b2-0001:p') = round(200 / 109.29, 2), j::text);
  r := r || pg_temp.ck('I11 con abrigo, la temperatura se publica con su sensor y abrigo',
    exists (select 1 from public.measurements where device_id = dev and external_id = 'b2-0001:t'
            and value = 9.9 and unit = '°C' and sensor_conditions = 'Abrigo de platos'));

  -- Rotación y revocación
  perform pg_temp.login(mgr);
  secret2 := public.device_rotate_credential(dev);
  perform pg_temp.reset();
  perform pg_temp.service();
  j := public.device_ingest('SGB-01', secret, '{"readings":[]}');
  v := public.device_ingest('SGB-01', secret2, '{"readings":[]}')::text;
  perform pg_temp.reset();
  r := r || pg_temp.ck('I12 tras rotar, la clave antigua deja de funcionar y la nueva funciona',
    j ->> 'error' = 'unauthorized' and v::jsonb ->> 'ok' = 'true', j::text || ' / ' || v);

  perform pg_temp.login(mgr);
  v := pg_temp.try(format($q$select public.device_revoke(%L, '')$q$, dev));
  perform public.device_revoke(dev, 'Equipo robado (prueba)');
  perform pg_temp.reset();
  perform pg_temp.service();
  j := public.device_ingest('SGB-01', secret2, '{"readings":[]}');
  perform pg_temp.reset();
  r := r || pg_temp.ck('I13 revocar exige motivo y deja al dispositivo sin acceso',
    v like '22023%' and j ->> 'error' = 'unauthorized'
    and (select not is_active and revoked_at is not null and credential_hash is null from public.devices where id = dev), v || ' / ' || j::text);

  -- Quitar el permiso de gestión
  update public.station_assignments set can_manage_devices = false where user_id = mgr and station_id = s4;
  perform pg_temp.login(mgr);
  v := pg_temp.try(format($q$select public.device_rotate_credential(%L)$q$, dev));
  select count(*) into n from public.device_events where device_id = dev;
  perform pg_temp.reset();
  r := r || pg_temp.ck('I14 al quitar el permiso de gestión, ya no administra ni ve eventos', v like '42501%' and n = 0, v);

  r := r || pg_temp.ck('I15 la bitácora registra alta, cambios de configuración, rotación y revocación',
    (select count(*) from public.audit_logs where entity_type = 'device' and entity_id = dev::text) >= 4
    and exists (select 1 from public.audit_logs where entity_id = dev::text and action = 'device.created' and actor_id = mgr));

  -- ---------------------------------------------------------------- informe
  raise exception E'\n===== INFORME FASE 7 (transacción revertida) =====\n%\nTotal: % · Fallidas: %',
    array_to_string(r, E'\n'),
    array_length(r, 1),
    (select count(*) from unnest(r) x where x like 'FAIL%');
end
$test$;
