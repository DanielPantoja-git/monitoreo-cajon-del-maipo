-- =============================================================================
-- 13 · Fase 7 — Nodos ESP32 y responsables de estación
--
--  a) Responsable de estación: una asignación con can_manage_devices = true
--     permite gestionar los dispositivos de ESA estación (no otras, ni cuentas).
--  b) Dispositivos solo por RPC: alta, edición, rotación y revocación.
--     La clave se genera en el servidor y se entrega UNA sola vez; se guarda
--     solo su SHA-256 (la clave tiene 192 bits aleatorios).
--  c) Calibración en sensor_configuration: el SERVIDOR convierte pulsos a mm,
--     así recalibrar no obliga a reinstalar el firmware.
--  d) public.device_ingest: recibe lecturas de un nodo (solo service_role,
--     es decir, solo la Edge Function ingest-measurement). Idempotente.
-- =============================================================================

-- a) Responsable de estación ----------------------------------------------------
alter table public.station_assignments
  add column can_manage_devices boolean not null default false;

grant insert (user_id, station_id, notes, can_manage_devices) on public.station_assignments to authenticated;
grant update (is_active, notes, can_manage_devices) on public.station_assignments to authenticated;

create or replace function private.can_manage_station(p_station_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1
    from public.station_assignments a
    join public.profiles p on p.id = a.user_id
    where a.user_id = auth.uid()
      and a.station_id = p_station_id
      and a.is_active
      and a.can_manage_devices
      and p.account_status = 'active'
  );
$$;
revoke all on function private.can_manage_station(uuid) from public;
grant execute on function private.can_manage_station(uuid) to authenticated, service_role;

-- Bitácora: registrar también el permiso de gestión.
create or replace function private.audit_row()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_entity text := tg_argv[0];
  v_action text;
  v_meta jsonb := '{}'::jsonb;
begin
  v_action := v_entity || '.' || case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end;

  if v_entity = 'station_assignment' then
    v_meta := jsonb_build_object('user_id', coalesce(new.user_id, old.user_id),
                                 'station_id', coalesce(new.station_id, old.station_id),
                                 'can_manage_devices', coalesce(new.can_manage_devices, old.can_manage_devices));
    if tg_op = 'UPDATE' and old.is_active and not new.is_active then
      v_action := 'station_assignment.revoked';
    end if;
  elsif v_entity = 'station' and tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(o.key, jsonb_build_object('antes', o.value, 'despues', n.value)), '{}'::jsonb)
      into v_meta
      from jsonb_each(to_jsonb(old)) o
      join jsonb_each(to_jsonb(new)) n using (key)
     where o.value is distinct from n.value and o.key <> 'updated_at';
    v_meta := jsonb_build_object('cambios', v_meta);
  elsif v_entity = 'device' and tg_op = 'UPDATE' then
    -- El contacto periódico (last_seen_at, time_quality) no se audita: queda en device_events.
    if (to_jsonb(new) - array['last_seen_at', 'time_quality', 'updated_at'])
       = (to_jsonb(old) - array['last_seen_at', 'time_quality', 'updated_at']) then
      return null;
    end if;
    -- Nunca se registra el hash: solo si cambió.
    v_meta := jsonb_build_object(
      'credential_rotated', new.credential_hash is distinct from old.credential_hash,
      'is_active', new.is_active, 'station_id', new.station_id,
      'config_changed', new.sensor_configuration is distinct from old.sensor_configuration);
  elsif v_entity = 'device' and tg_op = 'INSERT' then
    v_meta := jsonb_build_object('station_id', new.station_id, 'device_code', new.device_code);
  elsif v_entity = 'measurement' and tg_op = 'INSERT' then
    v_meta := jsonb_build_object('station_id', new.station_id, 'source', new.source,
                                 'variable_type', new.variable_type);
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), v_action, v_entity,
          case when tg_op = 'DELETE' then old.id::text else new.id::text end, v_meta);
  return null;
end;
$$;
revoke all on function private.audit_row() from public;

-- b) Dispositivos: lectura para responsables; escritura solo por RPC -------------
revoke insert, update on public.devices from authenticated;

drop policy if exists devices_insert_admin on public.devices;
drop policy if exists devices_update_admin on public.devices;
drop policy if exists devices_select_public on public.devices;
create policy devices_select_public on public.devices
  for select to anon, authenticated
  using (
    (is_active and exists (select 1 from public.stations s where s.id = station_id and s.is_public))
    or (select private.can_manage_station(station_id))
  );

drop policy if exists device_events_select_admin on public.device_events;
create policy device_events_select_manager on public.device_events
  for select to authenticated
  using (exists (
    select 1 from public.devices d
    where d.id = device_id and (select private.can_manage_station(d.station_id))
  ));

-- Configuración de sensores (lo que el servidor necesita para convertir) ---------
create or replace function private.validate_sensor_configuration(p jsonb)
returns jsonb
language plpgsql immutable set search_path = ''
as $$
declare
  v_ml numeric;
  v_area numeric;
  v_ppt int;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Configuración de sensores inválida' using errcode = '22023';
  end if;
  if jsonb_typeof(p -> 'precipitation') = 'object' then
    v_ml   := (p #>> '{precipitation,ml_per_tip}')::numeric;
    v_area := (p #>> '{precipitation,funnel_area_cm2}')::numeric;
    v_ppt  := coalesce((p #>> '{precipitation,pulses_per_tip}')::int, 1);
    if v_ml is null or v_ml < 0.5 or v_ml > 100 then
      raise exception 'Volumen por vuelco fuera de rango (0,5 a 100 ml)' using errcode = '22023';
    end if;
    if v_area is null or v_area < 10 or v_area > 2000 then
      raise exception 'Área de la boca fuera de rango (10 a 2000 cm²)' using errcode = '22023';
    end if;
    if v_ppt not in (1, 2) then
      raise exception 'Pulsos por vuelco debe ser 1 o 2' using errcode = '22023';
    end if;
  end if;
  if p ? 'temperature' and jsonb_typeof(p -> 'temperature') = 'object'
     and jsonb_typeof(coalesce(p #> '{temperature,shielded}', 'false'::jsonb)) <> 'boolean' then
    raise exception 'temperature.shielded debe ser verdadero o falso' using errcode = '22023';
  end if;
  return p;
exception when invalid_text_representation then
  raise exception 'Configuración de sensores con valores no numéricos' using errcode = '22023';
end;
$$;
revoke all on function private.validate_sensor_configuration(jsonb) from public;

create or replace function private.new_device_secret(out secret text, out secret_hash text)
language plpgsql volatile set search_path = ''
as $$
begin
  secret := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  secret_hash := 'sha256:' || encode(extensions.digest(secret, 'sha256'), 'hex');
end;
$$;
revoke all on function private.new_device_secret() from public;

-- Alta: devuelve la clave UNA vez.
create or replace function public.device_create(
  p_station_id uuid, p_device_code text, p_name text,
  p_sensor_configuration jsonb, p_installed_at date default null
)
returns table (device_id uuid, device_code text, secret text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_s record;
  v_id uuid;
  v_code text := upper(trim(p_device_code));
begin
  if not private.can_manage_station(p_station_id) then
    raise exception 'No tiene permiso para gestionar dispositivos de esta estación' using errcode = '42501';
  end if;
  if not exists (select 1 from public.stations s where s.id = p_station_id and s.is_active and s.status <> 'retired') then
    raise exception 'La estación no está activa' using errcode = '23514';
  end if;
  select * into v_s from private.new_device_secret();
  insert into public.devices (device_code, name, station_id, sensor_configuration, installed_at,
                              credential_hash, credential_rotated_at, is_active, is_simulated)
  values (v_code, trim(p_name), p_station_id, private.validate_sensor_configuration(p_sensor_configuration),
          p_installed_at, v_s.secret_hash, now(), true, false)
  returning id into v_id;
  insert into public.device_events (device_id, event_type, description, metadata)
  values (v_id, 'credential_issued', 'Dispositivo registrado', jsonb_build_object('by', auth.uid()));
  return query select v_id, v_code, v_s.secret;
exception when unique_violation then
  raise exception 'Ya existe un dispositivo con el código %', v_code using errcode = '23505';
end;
$$;

-- Edición (nombre, configuración, fecha de instalación). No cambia de estación.
create or replace function public.device_update(
  p_device_id uuid, p_name text, p_sensor_configuration jsonb, p_installed_at date default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_station uuid;
begin
  select station_id into v_station from public.devices where id = p_device_id and not is_simulated;
  if v_station is null or not private.can_manage_station(v_station) then
    raise exception 'No tiene permiso sobre este dispositivo' using errcode = '42501';
  end if;
  update public.devices
     set name = trim(p_name),
         sensor_configuration = private.validate_sensor_configuration(p_sensor_configuration),
         installed_at = p_installed_at
   where id = p_device_id;
  insert into public.device_events (device_id, event_type, description, metadata)
  values (p_device_id, 'config_changed', 'Configuración actualizada', jsonb_build_object('by', auth.uid()));
end;
$$;

-- Rotación: invalida la clave anterior al instante y (re)activa el dispositivo.
create or replace function public.device_rotate_credential(p_device_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_station uuid;
  v_s record;
begin
  select station_id into v_station from public.devices where id = p_device_id and not is_simulated;
  if v_station is null or not private.can_manage_station(v_station) then
    raise exception 'No tiene permiso sobre este dispositivo' using errcode = '42501';
  end if;
  select * into v_s from private.new_device_secret();
  update public.devices
     set credential_hash = v_s.secret_hash, credential_rotated_at = now(), is_active = true, revoked_at = null
   where id = p_device_id;
  insert into public.device_events (device_id, event_type, description, metadata)
  values (p_device_id, 'credential_issued', 'Clave nueva generada (la anterior deja de funcionar)', jsonb_build_object('by', auth.uid()));
  return v_s.secret;
end;
$$;

-- Revocación: borra el hash (ninguna clave funciona) y desactiva.
create or replace function public.device_revoke(p_device_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_station uuid;
begin
  select station_id into v_station from public.devices where id = p_device_id and not is_simulated;
  if v_station is null or not private.can_manage_station(v_station) then
    raise exception 'No tiene permiso sobre este dispositivo' using errcode = '42501';
  end if;
  if p_reason is null or char_length(trim(p_reason)) < 3 then
    raise exception 'Indique el motivo de la revocación' using errcode = '22023';
  end if;
  update public.devices
     set credential_hash = null, is_active = false, revoked_at = now()
   where id = p_device_id;
  insert into public.device_events (device_id, event_type, description, metadata)
  values (p_device_id, 'revoked', trim(p_reason), jsonb_build_object('by', auth.uid()));
end;
$$;

revoke all on function public.device_create(uuid, text, text, jsonb, date) from public, anon;
revoke all on function public.device_update(uuid, text, jsonb, date) from public, anon;
revoke all on function public.device_rotate_credential(uuid) from public, anon;
revoke all on function public.device_revoke(uuid, text) from public, anon;
grant execute on function public.device_create(uuid, text, text, jsonb, date) to authenticated;
grant execute on function public.device_update(uuid, text, jsonb, date) to authenticated;
grant execute on function public.device_rotate_credential(uuid) to authenticated;
grant execute on function public.device_revoke(uuid, text) to authenticated;

-- Estaciones que la persona puede gestionar (para el formulario de alta).
create or replace function public.get_manageable_stations()
returns table (id uuid, station_code text, name text, sector text, is_simulated boolean)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.station_code, s.name, s.sector, s.is_simulated
  from public.stations s
  where s.is_active and s.status <> 'retired' and private.can_manage_station(s.id)
  order by s.sector, s.name;
$$;
revoke all on function public.get_manageable_stations() from public, anon;
grant execute on function public.get_manageable_stations() to authenticated;

-- d) Ingesta desde el nodo -----------------------------------------------------
-- p_payload = {
--   "time_quality": "ntp" | "rtc" | "estimated" | "unknown",
--   "firmware": "1.0.0", "rssi": -60, "uptime_s": 1234, "boot_count": 3,
--   "readings": [ { "message_id": "…", "period_start": "…Z", "period_end": "…Z",
--                   "pulses": 3, "temperature_c": 12.5, "humidity_pct": 80 } ]
-- }
-- Devuelve: { ok, device_code, results: [ {message_id, status} ] }
create or replace function public.device_ingest(p_device_code text, p_secret text, p_payload jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_dev record;
  v_cfg jsonb;
  v_tq public.time_quality;
  v_r jsonb;
  v_results jsonb := '[]'::jsonb;
  v_pulses int;
  v_ppt int;
  v_ml numeric;
  v_area numeric;
  v_mm numeric;
  v_mid text;
  v_ps timestamptz;
  v_pe timestamptz;
  v_temp numeric;
  v_shielded boolean;
  v_new int;
  v_dup int;
  v_accepted int := 0;
  v_duplicates int := 0;
  v_rejected int := 0;
  v_attempted int;
  v_env jsonb := '[]'::jsonb;
begin
  select d.*, s.is_active as st_active, s.status as st_status
    into v_dev
    from public.devices d join public.stations s on s.id = d.station_id
   where d.device_code = upper(trim(p_device_code));

  -- Misma respuesta para "no existe" y "clave incorrecta" (no revelar códigos válidos).
  if v_dev.id is null or v_dev.credential_hash is null
     or v_dev.credential_hash <> 'sha256:' || encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex') then
    -- Como máximo un evento por minuto (evita inundar la bitácora).
    if v_dev.id is not null and not exists (
      select 1 from public.device_events e
      where e.device_id = v_dev.id and e.event_type = 'auth_failed' and e.received_at > now() - interval '1 minute'
    ) then
      insert into public.device_events (device_id, event_type, description, metadata)
      values (v_dev.id, 'auth_failed', 'Intento con clave inválida o revocada', '{}'::jsonb);
    end if;
    return jsonb_build_object('ok', false, 'error', 'unauthorized');
  end if;
  if not v_dev.is_active then
    return jsonb_build_object('ok', false, 'error', 'device_inactive');
  end if;
  if not v_dev.st_active or v_dev.st_status = 'retired' then
    return jsonb_build_object('ok', false, 'error', 'station_inactive');
  end if;

  v_cfg := v_dev.sensor_configuration;
  v_tq := case when p_payload ->> 'time_quality' in ('ntp', 'rtc', 'estimated', 'unknown')
               then (p_payload ->> 'time_quality')::public.time_quality else 'unknown' end;
  v_ppt  := coalesce((v_cfg #>> '{precipitation,pulses_per_tip}')::int, 1);
  v_ml   := (v_cfg #>> '{precipitation,ml_per_tip}')::numeric;
  v_area := (v_cfg #>> '{precipitation,funnel_area_cm2}')::numeric;
  v_shielded := coalesce((v_cfg #>> '{temperature,shielded}')::boolean, false);

  if coalesce(jsonb_typeof(p_payload -> 'readings'), '') <> 'array' or jsonb_array_length(p_payload -> 'readings') > 48 then
    return jsonb_build_object('ok', false, 'error', 'invalid_payload');
  end if;

  for v_r in select * from jsonb_array_elements(p_payload -> 'readings') loop
   v_mid := left(v_r ->> 'message_id', 80);
   begin  -- cada lectura se acepta o rechaza por separado (subtransacción)
    if v_mid is null or v_mid !~ '^[A-Za-z0-9_.-]{1,80}$' then
      raise exception 'message_id inválido' using errcode = '22023';
    end if;
    v_ps := (v_r ->> 'period_start')::timestamptz;
    v_pe := (v_r ->> 'period_end')::timestamptz;
    v_pulses := (v_r ->> 'pulses')::int;
    if v_ps is null or v_pe is null or v_pe <= v_ps or v_pe - v_ps > interval '1 day' then
      raise exception 'Intervalo inválido' using errcode = '22023';
    end if;
    if v_pulses is not null and (v_pulses < 0 or v_pulses > 10000) then
      raise exception 'Pulsos fuera de rango' using errcode = '22023';
    end if;
    v_new := 0;
    v_attempted := 0;

    -- Precipitación (solo si el dispositivo tiene pluviómetro calibrado)
    if v_pulses is not null and v_ml is not null and v_area is not null then
      -- mm = vuelcos × ml / área(cm²) × 10   (1 ml = 1 cm³; 1 cm = 10 mm)
      v_mm := round((v_pulses::numeric / v_ppt) * v_ml / v_area * 10, 2);
      insert into public.measurements (
        variable_type, value, unit, measurement_status, measured_at, period_start, period_end,
        time_quality, station_id, source, device_id, external_id, instrument_type, calibration_reference)
      values (
        'precipitation', v_mm, 'mm', case when v_mm > 0 then 'quantified' else 'zero' end::public.measurement_status,
        v_pe, v_ps, v_pe, v_tq, v_dev.station_id, 'automatic', v_dev.id, v_mid || ':p',
        'Pluviómetro de balancín (nodo ' || v_dev.device_code || ')',
        format('%s pulsos; %s pulso(s)/vuelco; %s ml/vuelco; boca %s cm²', v_pulses, v_ppt, v_ml, v_area))
      on conflict (device_id, external_id) where device_id is not null and external_id is not null do nothing;
      get diagnostics v_new = row_count;
      v_attempted := v_attempted + 1;
    end if;

    -- Temperatura: solo se publica si el sensor está bajo abrigo (PROMPT §13.1).
    v_temp := (v_r ->> 'temperature_c')::numeric;
    if v_temp is not null and v_shielded then
      insert into public.measurements (
        variable_type, value, unit, measurement_status, measured_at, time_quality,
        station_id, source, device_id, external_id, instrument_type, sensor_conditions)
      values (
        'temperature', round(v_temp, 1), '°C', 'quantified', v_pe, v_tq,
        v_dev.station_id, 'automatic', v_dev.id, v_mid || ':t',
        coalesce(v_cfg #>> '{temperature,sensor}', 'Sensor del nodo ' || v_dev.device_code),
        coalesce(v_cfg #>> '{temperature,shelter}', 'Bajo abrigo'))
      on conflict (device_id, external_id) where device_id is not null and external_id is not null do nothing;
      get diagnostics v_dup = row_count;
      v_new := v_new + v_dup;
      v_attempted := v_attempted + 1;
    end if;

    -- Humedad y temperatura sin abrigo: dato técnico, no publicado.
    if v_r ? 'humidity_pct' or (v_temp is not null and not v_shielded) then
      v_env := v_env || jsonb_build_object('period_end', v_pe, 'humidity_pct', v_r -> 'humidity_pct',
                                           'temperature_c', case when v_shielded then null else v_r -> 'temperature_c' end);
    end if;

    if v_new > 0 then
      v_accepted := v_accepted + 1;
      v_results := v_results || jsonb_build_object('message_id', v_mid, 'status', 'accepted');
    elsif v_attempted > 0 then
      v_duplicates := v_duplicates + 1;
      v_results := v_results || jsonb_build_object('message_id', v_mid, 'status', 'duplicate');
    else
      -- Sin pluviómetro configurado ni temperatura publicable: solo dato técnico.
      v_results := v_results || jsonb_build_object('message_id', v_mid, 'status', 'event_only');
    end if;
   exception when others then
    -- Rechazo definitivo de ESA lectura: el nodo no debe reintentarla.
    v_rejected := v_rejected + 1;
    v_results := v_results || jsonb_build_object('message_id', v_mid, 'status', 'rejected', 'reason', left(sqlerrm, 200));
   end;
  end loop;

  update public.devices set last_seen_at = now(), time_quality = v_tq where id = v_dev.id;

  insert into public.device_events (device_id, event_type, event_timestamp, description, metadata)
  values (v_dev.id, 'ingest', now(), format('%s nuevas, %s repetidas, %s rechazadas', v_accepted, v_duplicates, v_rejected),
          jsonb_strip_nulls(jsonb_build_object(
            'firmware', p_payload -> 'firmware', 'rssi', p_payload -> 'rssi',
            'uptime_s', p_payload -> 'uptime_s', 'boot_count', p_payload -> 'boot_count',
            'time_quality', v_tq, 'accepted', v_accepted, 'duplicates', v_duplicates, 'rejected', v_rejected,
            'environment', case when jsonb_array_length(v_env) > 0 then v_env end)));

  return jsonb_build_object('ok', true, 'device_code', v_dev.device_code, 'results', v_results);
end;
$$;
revoke all on function public.device_ingest(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.device_ingest(text, text, jsonb) to service_role;
