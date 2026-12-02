-- =============================================================================
-- PRUEBAS DE SEGURIDAD Y REGLAS DE NEGOCIO (PROMPT §27)
-- Ejecutar completo como postgres (SQL Editor de Supabase o MCP execute_sql).
-- Todo ocurre en una transacción que se REVIERTE al final con RAISE EXCEPTION:
-- el mensaje de error contiene el informe PASS/FAIL y no queda ningún dato.
-- =============================================================================
do $test$
declare
  obs1 uuid := '00000000-0000-4000-8000-000000000001';
  obs2 uuid := '00000000-0000-4000-8000-000000000002';
  adm  uuid := '00000000-0000-4000-8000-000000000003';
  dis  uuid := '00000000-0000-4000-8000-000000000004';
  inv  uuid := '00000000-0000-4000-8000-000000000005';
  s1 uuid; s2 uuid;
  r text[] := '{}';
  v text; n int; m1 uuid; mdis uuid; a1 uuid;
begin
  -- ---------------------------------------------------------------- helpers
  execute $f$
    create function pg_temp.login(p uuid) returns void language sql as $b$
      select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true),
             set_config('role', 'authenticated', true);
    $b$;
    create function pg_temp.anon() returns void language sql as $b$
      select set_config('request.jwt.claims', '{"role":"anon"}', true), set_config('role', 'anon', true);
    $b$;
    create function pg_temp.reset() returns void language sql as $b$
      select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
    $b$;
    create function pg_temp.try(q text) returns text language plpgsql as $b$
    begin execute q; return 'OK';
    exception when others then return sqlstate || ': ' || sqlerrm; end $b$;
    create function pg_temp.ins(st text, val text, ps text, pe text, station uuid, ext text) returns text
    language sql as $b$
      select pg_temp.try(format(
        'insert into public.measurements (variable_type, value, unit, measurement_status, measured_at, period_start, period_end, station_id, external_id, estimated_min_value) values (''precipitation'', %s, ''mm'', %L, %L, %L, %L, %L, %L, null)',
        val, st, pe, ps, pe, station, ext));
    $b$;
    create function pg_temp.ck(name text, ok boolean, detail text default '') returns text language sql as $b$
      select case when ok then 'PASS ' else 'FAIL ' end || name || case when ok then '' else ' → ' || coalesce(detail, 'null') end;
    $b$;
  $f$;

  -- ---------------------------------------------------------------- setup
  select id into s1 from public.stations where station_code = 'SIM-01';
  select id into s2 from public.stations where station_code = 'SIM-02';

  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select u, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
         'test' || right(u::text, 1) || '@example.invalid',
         jsonb_build_object('full_name', 'Prueba ' || right(u::text, 1), 'role', 'admin'),  -- intento de escalar rol vía metadatos
         now(), now()
  from unnest(array[obs1, obs2, adm, dis, inv]) u;

  r := r || pg_temp.ck('U1 perfil creado como observer aunque metadatos digan admin',
    (select count(*) from public.profiles where id in (obs1, obs2, adm, dis, inv) and role = 'observer' and account_status = 'invited') = 5);

  update public.profiles set account_status = 'active' where id in (obs1, obs2, adm, dis);
  update public.profiles set role = 'admin' where id = adm;
  insert into public.station_assignments (user_id, station_id) values (obs1, s1), (obs2, s2), (dis, s1), (inv, s1);

  -- ================================================================ VISITANTE
  perform pg_temp.anon();
  select count(*) into n from public.measurements;
  perform pg_temp.reset();
  r := r || pg_temp.ck('A1 visitante puede consultar mediciones', n > 0, n::text);

  perform pg_temp.anon();
  v := pg_temp.try('select latitude_private from public.stations');
  perform pg_temp.reset();
  r := r || pg_temp.ck('A2 visitante NO ve coordenadas privadas', v like '42501%', v);

  perform pg_temp.anon();
  v := pg_temp.try('select observer_id from public.measurements');
  perform pg_temp.reset();
  r := r || pg_temp.ck('A3 visitante NO ve identidad del observador', v like '42501%', v);

  perform pg_temp.anon();
  v := pg_temp.ins('zero', '0', '2026-10-01 08:00-03', '2026-10-02 08:00-03', s1, 'anon-1');
  perform pg_temp.reset();
  r := r || pg_temp.ck('A4 visitante NO puede registrar', v like '42501%', v);

  perform pg_temp.anon();
  select count(*) into n from public.observations where moderation_status = 'pending_review';
  perform pg_temp.reset();
  r := r || pg_temp.ck('A5 visitante NO ve observaciones pendientes', n = 0, n::text);

  perform pg_temp.anon();
  v := pg_temp.try('select public.get_my_stations()');
  perform pg_temp.reset();
  r := r || pg_temp.ck('A6 visitante NO puede ejecutar get_my_stations', v like '42501%', v);

  perform pg_temp.anon();
  v := pg_temp.try('select credential_hash from public.devices');
  perform pg_temp.reset();
  r := r || pg_temp.ck('A7 visitante NO ve hash de credencial de dispositivos', v like '42501%', v);

  -- ================================================================ AUTENTICACIÓN / AUTORÍA
  perform pg_temp.login(obs1);
  v := pg_temp.try(format(
    'insert into public.measurements (variable_type, value, unit, measurement_status, measured_at, period_start, period_end, station_id, observer_id) values (''precipitation'', 0, ''mm'', ''zero'', ''2026-10-02 08:00-03'', ''2026-10-01 08:00-03'', ''2026-10-02 08:00-03'', %L, %L)',
    s1, obs2));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B1 NO se puede enviar observer_id (suplantación)', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('zero', '0', '2026-10-01 08:00-03', '2026-10-02 08:00-03', s1, 'obs1-zero');
  perform pg_temp.reset();
  select id into m1 from public.measurements where external_id = 'obs1-zero';
  r := r || pg_temp.ck('B2 observador registra en su estación', v = 'OK', v);
  r := r || pg_temp.ck('B3 autor = sesión autenticada, origen community, pendiente de revisión',
    exists (select 1 from public.measurements where id = m1 and observer_id = obs1 and source = 'community'
            and validation_status = 'pending_review' and received_at_server is not null));

  perform pg_temp.login(obs1);
  v := pg_temp.ins('zero', '0', '2026-10-01 08:00-03', '2026-10-02 08:00-03', s2, 'obs1-ajena');
  perform pg_temp.reset();
  r := r || pg_temp.ck('B4 observador NO registra en estación ajena', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('update public.profiles set role = ''admin'' where id = %L', obs1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B5 usuario NO puede modificar su rol', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('update public.profiles set account_status = ''active'' where id = %L', obs1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B6 usuario NO puede modificar su estado', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('update public.profiles set full_name = ''Nombre nuevo'' where id = %L', obs1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B7 usuario SÍ puede cambiar su nombre', v = 'OK' and (select full_name from public.profiles where id = obs1) = 'Nombre nuevo', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('insert into public.station_assignments (user_id, station_id) values (%L, %L)', obs1, s2));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B8 observador NO puede asignarse estaciones', v like '42501%', v);

  perform pg_temp.login(inv);
  v := pg_temp.ins('zero', '0', '2026-10-01 08:00-03', '2026-10-02 08:00-03', s1, 'inv-1');
  perform pg_temp.reset();
  r := r || pg_temp.ck('B9 cuenta invitada (no activada) NO registra', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('select count(*) from public.measurements where id = %L', m1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('B10 observador ve su propio registro', v = 'OK', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try('select latitude_private from public.get_my_stations()');
  select count(*) into n from public.get_my_stations();
  perform pg_temp.reset();
  r := r || pg_temp.ck('B11 get_my_stations entrega solo sus estaciones con ubicación exacta', v = 'OK' and n = 1, v || ' n=' || n);

  -- ================================================================ PLUVIOMETRÍA
  perform pg_temp.login(obs1);
  v := pg_temp.ins('trace', '0', '2026-10-02 08:00-03', '2026-10-03 08:00-03', s1, 'p-trace0');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P1 traza NO se puede guardar como 0 mm', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('trace', 'null', '2026-10-02 08:00-03', '2026-10-03 08:00-03', s1, 'p-trace');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P2 traza sin valor se guarda', v = 'OK', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('not_measured', '0', '2026-10-03 08:00-03', '2026-10-04 08:00-03', s1, 'p-nm0');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P3 no medido NO se convierte en 0 mm', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('zero', 'null', '2026-10-03 08:00-03', '2026-10-04 08:00-03', s1, 'p-zeronull');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P4 "0 mm" exige valor 0 explícito', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('snow', '15', '2026-10-03 08:00-03', '2026-10-04 08:00-03', s1, 'p-snow15');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P5 nieve NO acepta milímetros sin método de fusión', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('overflow', '100', '2026-10-03 08:00-03', '2026-10-04 08:00-03', s1, 'p-ovf100');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P6 rebalse NO se guarda como valor exacto', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format(
    'insert into public.measurements (variable_type, unit, measurement_status, measured_at, period_start, period_end, station_id, external_id, estimated_min_value) values (''precipitation'', ''mm'', ''overflow'', ''2026-10-04 08:00-03'', ''2026-10-03 08:00-03'', ''2026-10-04 08:00-03'', %L, ''p-ovf'', 100)', s1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('P7 rebalse con límite inferior estimado se guarda', v = 'OK', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('quantified', '-2', '2026-10-04 08:00-03', '2026-10-05 08:00-03', s1, 'p-neg');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P8 precipitación negativa rechazada', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('quantified', '5', '2026-10-06 08:00-03', '2026-10-05 08:00-03', s1, 'p-inv');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P9 período invertido rechazado', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format(
    'insert into public.measurements (variable_type, value, unit, measurement_status, measured_at, station_id, external_id) values (''precipitation'', 3, ''mm'', ''quantified'', ''2026-10-05 08:00-03'', %L, ''p-noperiod'')', s1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('P10 precipitación manual exige intervalo', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('quantified', '12.5', '2026-10-10 08:00-03', '2026-10-11 08:00-03', s1, 'p-a');
  v := v || ' / ' || pg_temp.ins('quantified', '8', '2026-10-10 20:00-03', '2026-10-11 20:00-03', s1, 'p-b');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P11 períodos superpuestos se guardan pero quedan marcados (ambos)',
    v = 'OK / OK' and (select count(*) from public.measurements where external_id in ('p-a', 'p-b') and validation_status = 'flagged') = 2, v);
  r := r || pg_temp.ck('P12 la marca de superposición queda versionada con motivo',
    exists (select 1 from public.measurement_revisions mr join public.measurements m on m.id = mr.measurement_id
            where m.external_id = 'p-a' and mr.reason like 'Superposición%'));

  perform pg_temp.login(obs2);
  v := pg_temp.ins('quantified', '4', '2026-10-11 08:00-03', '2026-10-12 08:00-03', s2, 'p-a');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P13 reintento con el mismo identificador NO duplica (idempotencia)', v like '23505%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('quantified', '4', '2030-01-01 08:00-03', '2030-01-02 08:00-03', s1, 'p-future');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P14 fecha futura rechazada', v like '23514%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.ins('quantified', '450', '2026-10-15 08:00-03', '2026-10-16 08:00-03', s1, 'p-big');
  perform pg_temp.reset();
  r := r || pg_temp.ck('P15 valor sobre rango configurable se guarda marcado para revisión',
    v = 'OK' and (select validation_status from public.measurements where external_id = 'p-big') = 'flagged', v);

  -- ================================================================ CORRECCIONES / AUDITORÍA
  perform pg_temp.login(obs1);
  v := pg_temp.try(format('update public.measurements set value = 99 where id = %L', m1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('C1 observador NO puede modificar mediciones directamente', v like '42501%', v);

  perform pg_temp.login(obs1);
  v := pg_temp.try(format('select public.admin_correct_measurement(%L, ''{"validation_status":"validated"}'', ''auto-validación'')', m1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('C2 observador NO puede usar funciones de administración', v like '42501%', v);

  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_correct_measurement(%L, ''{"validation_status":"validated"}'', '''')', m1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('C3 corrección sin motivo rechazada', v like '23514%', v);

  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_correct_measurement(%L, ''{"measurement_status":"quantified","value":1.5}'', ''Relectura confirmada con el observador'')', m1));
  perform pg_temp.reset();
  r := r || pg_temp.ck('C4 admin corrige con motivo; versión anterior conservada',
    v = 'OK' and exists (
      select 1 from public.measurement_revisions
      where measurement_id = m1 and previous_version ->> 'measurement_status' = 'zero'
        and new_version ->> 'value' = '1.50' and changed_by = adm), v);

  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_correct_measurement(%L, ''{"observer_id":"%s"}'', ''cambiar autor'')', m1, obs2));
  perform pg_temp.reset();
  r := r || pg_temp.ck('C5 ni el admin puede cambiar el autor', v like '42501%', v);

  v := pg_temp.try(format('delete from public.measurements where id = %L', m1));
  r := r || pg_temp.ck('C6 mediciones reales no se eliminan (ni como postgres)', v like '42501%', v);

  perform pg_temp.login(obs1);
  select count(*) into n from public.audit_logs;
  perform pg_temp.reset();
  r := r || pg_temp.ck('C7 observador NO lee la bitácora', n = 0, n::text);

  perform pg_temp.login(adm);
  select count(*) into n from public.audit_logs where action in ('measurement.created', 'measurement.corrected', 'station_assignment.created');
  perform pg_temp.reset();
  r := r || pg_temp.ck('C8 admin lee bitácora con creaciones, correcciones y asignaciones', n >= 3, n::text);

  -- ================================================================ DESACTIVACIÓN
  perform pg_temp.login(dis);
  v := pg_temp.ins('zero', '0', '2026-10-20 08:00-03', '2026-10-21 08:00-03', s1, 'dis-before');
  perform pg_temp.reset();
  select id into mdis from public.measurements where external_id = 'dis-before';

  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_set_account_status(%L, ''disabled'', ''Fin de colaboración'')', dis));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D1 admin desactiva cuenta', v = 'OK', v);

  perform pg_temp.login(dis);
  v := pg_temp.ins('zero', '0', '2026-10-21 08:00-03', '2026-10-22 08:00-03', s1, 'dis-after');
  perform pg_temp.reset();
  r := r || pg_temp.ck('D2 usuario desactivado NO puede registrar ni sincronizar', v like '42501%', v);
  r := r || pg_temp.ck('D3 históricos del usuario desactivado permanecen con su autor',
    exists (select 1 from public.measurements where id = mdis and observer_id = dis));

  -- Aislar la prueba: en la base real puede haber otros administradores
  -- (todo se revierte al final, no afecta a las cuentas reales).
  update public.profiles set role = 'observer' where role = 'admin' and id <> adm;
  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_set_account_status(%L, ''disabled'', ''prueba'')', adm));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D4 no se puede desactivar al último administrador', v like '23514%', v);

  perform pg_temp.login(adm);
  v := pg_temp.try(format('select public.admin_set_account_status(%L, ''active'', ''Retoma colaboración'')', dis));
  perform pg_temp.reset();
  r := r || pg_temp.ck('D5 la desactivación es reversible', v = 'OK'
    and (select account_status from public.profiles where id = dis) = 'active', v);

  -- Retiro de asignación
  select id into a1 from public.station_assignments where user_id = obs1 and station_id = s1 and is_active;
  perform pg_temp.login(adm);
  v := pg_temp.try(format('update public.station_assignments set is_active = false where id = %L', a1));
  perform pg_temp.reset();
  perform pg_temp.login(obs1);
  v := v || ' / ' || pg_temp.ins('zero', '0', '2026-10-25 08:00-03', '2026-10-26 08:00-03', s1, 'obs1-after-revoke');
  perform pg_temp.reset();
  r := r || pg_temp.ck('D6 tras retirar la asignación, el observador ya no registra en esa estación', v like 'OK / 42501%', v);
  r := r || pg_temp.ck('D7 la asignación retirada queda en el historial',
    exists (select 1 from public.station_assignments where id = a1 and not is_active and revoked_at is not null and revoked_by = adm));

  -- ================================================================ OBSERVACIONES
  perform pg_temp.login(obs2);
  v := pg_temp.try(format(
    'insert into public.observations (category, description, observed_at, station_id) values (''rockfall'', ''Prueba de reporte'', now() - interval ''1 hour'', %L)', s2));
  perform pg_temp.reset();
  r := r || pg_temp.ck('O1 observación nueva queda PENDIENTE y con autor de la sesión', v = 'OK' and exists (
    select 1 from public.observations where description = 'Prueba de reporte'
      and moderation_status = 'pending_review' and observer_id = obs2 and published_at is null), v);

  perform pg_temp.login(obs2);
  v := pg_temp.try(format(
    'insert into public.observations (category, description, observed_at, station_id, moderation_status) values (''rockfall'', ''Autopublicada'', now(), %L, ''verified'')', s2));
  perform pg_temp.reset();
  r := r || pg_temp.ck('O2 observador NO puede autopublicar', v like '42501%', v);

  perform pg_temp.anon();
  select count(*) into n from public.observations where description = 'Prueba de reporte';
  perform pg_temp.reset();
  r := r || pg_temp.ck('O3 observación pendiente NO es pública', n = 0, n::text);

  -- ================================================================ DATOS SIMULADOS
  perform pg_temp.login(obs1);
  v := pg_temp.try('select public.admin_purge_simulated_data()');
  perform pg_temp.reset();
  r := r || pg_temp.ck('S1 observador NO puede limpiar datos simulados', v like '42501%', v);

  -- Aquí hay datos reales (de prueba) en estaciones simuladas: la limpieza debe negarse.
  perform pg_temp.login(adm);
  v := pg_temp.try('select public.admin_purge_simulated_data()');
  perform pg_temp.reset();
  r := r || pg_temp.ck('S2 la limpieza se niega si destruiría datos reales',
    v like '23514%' and exists (select 1 from public.measurements where id = m1)
    and exists (select 1 from public.measurements where source = 'simulated'), v);

  -- ---------------------------------------------------------------- informe
  raise exception E'\n===== INFORME (transacción revertida) =====\n%\nTotal: % · Fallidas: %',
    array_to_string(r, E'\n'),
    array_length(r, 1),
    (select count(*) from unnest(r) x where x like 'FAIL%');
end
$test$;
