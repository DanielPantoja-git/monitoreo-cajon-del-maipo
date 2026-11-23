-- =============================================================================
-- 02 · LÓGICA EN BASE DE DATOS
-- Identidad del autor, permisos por estación, validaciones, superposición de
-- intervalos, versionado y auditoría. Todo se aplica en el servidor: el
-- frontend no puede saltárselo.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Auxiliares de seguridad (schema private: no expuesto por la API)
-- -----------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and account_status = 'active'
  );
$$;

create or replace function private.is_active_user()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and account_status = 'active'
  );
$$;

create or replace function private.has_active_assignment(p_station_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.station_assignments a
    join public.profiles p on p.id = a.user_id
    where a.user_id = auth.uid()
      and a.station_id = p_station_id
      and a.is_active
      and p.account_status = 'active'
  );
$$;

create or replace function private.change_reason()
returns text
language sql stable set search_path = ''
as $$
  select nullif(btrim(current_setting('app.change_reason', true)), '');
$$;

create or replace function private.setting_numeric(p_key text, p_default numeric)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce((select (value #>> '{}')::numeric from public.system_settings where key = p_key), p_default);
$$;

create or replace function private.log_audit(
  p_action text, p_entity_type text, p_entity_id text, p_metadata jsonb default '{}'::jsonb
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_action, p_entity_type, p_entity_id, coalesce(p_metadata, '{}'::jsonb));
$$;

revoke all on function private.is_admin() from public;
revoke all on function private.is_active_user() from public;
revoke all on function private.has_active_assignment(uuid) from public;
revoke all on function private.change_reason() from public;
revoke all on function private.setting_numeric(text, numeric) from public;
revoke all on function private.log_audit(text, text, text, jsonb) from public;
grant execute on function private.is_admin() to anon, authenticated, service_role;
grant execute on function private.is_active_user() to anon, authenticated, service_role;
grant execute on function private.has_active_assignment(uuid) to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- updated_at genérico
-- -----------------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger stations_touch before update on public.stations
  for each row execute function private.touch_updated_at();
create trigger devices_touch before update on public.devices
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Usuarios: el perfil nace al crearse la cuenta (solo por invitación).
-- El rol SIEMPRE es 'observer'; nunca se toma de metadatos del cliente.
-- -----------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role, account_status)
  values (
    new.id,
    left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120),
    'observer',
    'invited'
  );
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (null, 'user.created', 'profile', new.id::text, '{}'::jsonb);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Al iniciar sesión por primera vez (aceptar invitación), la cuenta pasa a activa.
create or replace function private.handle_user_first_sign_in()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.last_sign_in_at is null and new.last_sign_in_at is not null then
    update public.profiles set account_status = 'active'
    where id = new.id and account_status = 'invited';
    if found then
      insert into public.audit_logs (actor_id, action, entity_type, entity_id)
      values (new.id, 'user.activated', 'profile', new.id::text);
    end if;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_first_sign_in
  after update of last_sign_in_at on auth.users
  for each row execute function private.handle_user_first_sign_in();

-- Defensa adicional: un usuario no administrador no puede cambiar su rol ni estado
-- (además, solo tiene privilegio de UPDATE sobre full_name).
create or replace function private.profiles_guard()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null
     and (new.role is distinct from old.role or new.account_status is distinct from old.account_status)
     and not private.is_admin() then
    raise exception 'No autorizado a modificar rol o estado de la cuenta' using errcode = '42501';
  end if;
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'Campos inmutables del perfil' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- -----------------------------------------------------------------------------
-- Estaciones y asignaciones
-- -----------------------------------------------------------------------------
create or replace function private.stations_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  elsif new.id is distinct from old.id or new.created_at is distinct from old.created_at
        or new.created_by is distinct from old.created_by then
    raise exception 'Campos inmutables de la estación' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger stations_before_write before insert or update on public.stations
  for each row execute function private.stations_before_write();

create or replace function private.assignments_before_write()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.assigned_by := coalesce(auth.uid(), new.assigned_by);
    new.assigned_at := now();
    new.is_active := true;
    new.revoked_at := null;
    new.revoked_by := null;
    return new;
  end if;

  -- UPDATE: solo se permite terminar una asignación (el historial no se reescribe).
  if new.user_id is distinct from old.user_id
     or new.station_id is distinct from old.station_id
     or new.assigned_by is distinct from old.assigned_by
     or new.assigned_at is distinct from old.assigned_at then
    raise exception 'Una asignación no se modifica: termínela y cree una nueva' using errcode = '42501';
  end if;
  if not old.is_active and new.is_active then
    raise exception 'Una asignación terminada no se reactiva: cree una nueva' using errcode = '42501';
  end if;
  if old.is_active and not new.is_active then
    new.revoked_at := now();
    new.revoked_by := coalesce(auth.uid(), new.revoked_by);
  else
    new.revoked_at := old.revoked_at;
    new.revoked_by := old.revoked_by;
  end if;
  return new;
end;
$$;

create trigger assignments_before_write before insert or update on public.station_assignments
  for each row execute function private.assignments_before_write();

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
                                 'station_id', coalesce(new.station_id, old.station_id));
    if tg_op = 'UPDATE' and old.is_active and not new.is_active then
      v_action := 'station_assignment.revoked';
    end if;
  elsif v_entity = 'device' and tg_op = 'UPDATE' then
    -- Nunca registrar el hash de la credencial en la bitácora.
    v_meta := jsonb_build_object(
      'credential_rotated', new.credential_hash is distinct from old.credential_hash,
      'is_active', new.is_active, 'station_id', new.station_id);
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

-- system_settings usa "key" como id: adaptador
create or replace function private.audit_setting()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  new.updated_at := now();
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'system_setting.updated', 'system_setting', new.key,
          jsonb_build_object('previous', old.value, 'new', new.value));
  return new;
end;
$$;

create trigger stations_audit after insert or update on public.stations
  for each row execute function private.audit_row('station');
create trigger assignments_audit after insert or update on public.station_assignments
  for each row execute function private.audit_row('station_assignment');
create trigger devices_audit after insert or update on public.devices
  for each row execute function private.audit_row('device');
create trigger system_settings_audit before update on public.system_settings
  for each row execute function private.audit_setting();

-- Las filas históricas no se borran (salvo datos simulados, ver más abajo).
create or replace function private.block_delete_unless_simulated()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_simulated boolean;
begin
  v_simulated := case tg_table_name
    when 'measurements'        then old.source = 'simulated'
    when 'observations'        then old.source = 'simulated'
    when 'stations'            then old.is_simulated
    when 'devices'             then old.is_simulated
    when 'station_assignments' then exists (select 1 from public.stations s where s.id = old.station_id and s.is_simulated)
    else false
  end;
  if not coalesce(v_simulated, false) then
    raise exception 'Los registros históricos no se eliminan (tabla %)', tg_table_name using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger measurements_no_delete before delete on public.measurements
  for each row execute function private.block_delete_unless_simulated();
create trigger observations_no_delete before delete on public.observations
  for each row execute function private.block_delete_unless_simulated();
create trigger stations_no_delete before delete on public.stations
  for each row execute function private.block_delete_unless_simulated();
create trigger devices_no_delete before delete on public.devices
  for each row execute function private.block_delete_unless_simulated();
create trigger assignments_no_delete before delete on public.station_assignments
  for each row execute function private.block_delete_unless_simulated();

-- -----------------------------------------------------------------------------
-- MEDICIONES
-- -----------------------------------------------------------------------------
create or replace function private.measurements_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_flags text[] := '{}';
begin
  new.created_at := now();
  new.updated_at := now();

  -- Recepción autoritativa del servidor (los datos simulados pueden traer su propia fecha).
  if new.source <> 'simulated' or v_uid is not null or new.received_at_server is null then
    new.received_at_server := now();
  end if;

  -- Solicitud de una persona autenticada: el autor y el origen los fija el servidor.
  if v_uid is not null then
    new.observer_id := v_uid;
    new.source := 'community';
    new.device_id := null;
    new.validation_status := 'pending_review';
    if new.time_quality in ('server', 'ntp', 'rtc') then
      new.time_quality := 'client';
    end if;
    if not private.is_active_user() then
      raise exception 'Su cuenta no está habilitada para registrar mediciones' using errcode = '42501';
    end if;
    if not private.has_active_assignment(new.station_id) then
      raise exception 'La estación no está asignada a su cuenta' using errcode = '42501';
    end if;
  end if;

  if not exists (
    select 1 from public.stations s
    where s.id = new.station_id and s.is_active and s.status <> 'retired'
  ) then
    raise exception 'La estación no está activa' using errcode = '23514';
  end if;

  -- Fechas en el futuro (solo si la hora es confiable).
  if new.time_quality not in ('estimated', 'unknown')
     and new.measured_at > now() + make_interval(mins => private.setting_numeric('validation.future_tolerance_minutes', 10)::int) then
    raise exception 'La fecha de medición está en el futuro' using errcode = '23514';
  end if;

  -- Rangos configurables: no se rechaza (no perder datos offline), se marca para revisión.
  if new.value is not null then
    if new.variable_type = 'precipitation'
       and new.value > private.setting_numeric('validation.precipitation_mm_max', 300) then
      v_flags := v_flags || 'valor sobre el máximo configurado';
    elsif new.variable_type = 'temperature'
       and (new.value < private.setting_numeric('validation.temperature_c_min', -30)
            or new.value > private.setting_numeric('validation.temperature_c_max', 45)) then
      v_flags := v_flags || 'temperatura fuera del rango configurado';
    end if;
  end if;

  -- Superposición de intervalos en la misma estación y mismo instrumento/origen.
  if new.variable_type = 'precipitation' and new.period_start is not null and exists (
    select 1 from public.measurements m
    where m.station_id = new.station_id
      and m.variable_type = 'precipitation'
      and m.source = new.source
      and m.device_id is not distinct from new.device_id
      and m.validation_status <> 'rejected'
      and m.period_start is not null
      and tstzrange(m.period_start, m.period_end) && tstzrange(new.period_start, new.period_end)
  ) then
    v_flags := v_flags || 'intervalo superpuesto con otra lectura de la estación';
  end if;

  if array_length(v_flags, 1) > 0 and new.validation_status <> 'rejected' then
    new.validation_status := 'flagged';
    new.notes := concat_ws(E'\n', new.notes, '[Sistema] Marcado para revisión: ' || array_to_string(v_flags, '; '));
  end if;

  return new;
end;
$$;

create trigger measurements_before_insert before insert on public.measurements
  for each row execute function private.measurements_before_insert();

-- Al detectar superposición, también se marcan las lecturas existentes
-- (ninguna entra en los acumulados hasta su revisión).
create or replace function private.measurements_after_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.variable_type = 'precipitation' and new.period_start is not null and new.validation_status = 'flagged' then
    perform set_config('app.change_reason', 'Superposición de intervalo detectada con la medición ' || new.id, true);
    update public.measurements m
       set validation_status = 'flagged'
     where m.id <> new.id
       and m.station_id = new.station_id
       and m.variable_type = 'precipitation'
       and m.source = new.source
       and m.device_id is not distinct from new.device_id
       and m.validation_status not in ('rejected', 'flagged')
       and m.period_start is not null
       and tstzrange(m.period_start, m.period_end) && tstzrange(new.period_start, new.period_end);
    perform set_config('app.change_reason', '', true);
  end if;
  return null;
end;
$$;

create trigger measurements_after_insert after insert on public.measurements
  for each row execute function private.measurements_after_insert();
create trigger measurements_audit_insert after insert on public.measurements
  for each row when (new.source <> 'simulated')
  execute function private.audit_row('measurement');

-- Correcciones: campos de identidad inmutables, motivo obligatorio, versión guardada.
create or replace function private.measurements_before_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.observer_id is distinct from old.observer_id
     or new.device_id is distinct from old.device_id
     or new.source is distinct from old.source
     or new.station_id is distinct from old.station_id
     or new.received_at_server is distinct from old.received_at_server
     or new.entered_at_client is distinct from old.entered_at_client
     or new.external_id is distinct from old.external_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Autor, origen, estación y fechas de recepción no se pueden modificar' using errcode = '42501';
  end if;
  if private.change_reason() is null then
    raise exception 'Toda corrección requiere un motivo' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger measurements_before_update before update on public.measurements
  for each row execute function private.measurements_before_update();

create or replace function private.measurements_after_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.measurement_revisions (measurement_id, previous_version, new_version, changed_by, reason)
  values (new.id, to_jsonb(old), to_jsonb(new), auth.uid(), private.change_reason());
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(),
          case when new.validation_status is distinct from old.validation_status
                    and new.value is not distinct from old.value
                    and new.measurement_status is not distinct from old.measurement_status
               then 'measurement.validation_changed' else 'measurement.corrected' end,
          'measurement', new.id::text,
          jsonb_build_object('reason', private.change_reason(),
                             'validation_status', new.validation_status));
  return null;
end;
$$;

create trigger measurements_after_update after update on public.measurements
  for each row execute function private.measurements_after_update();

-- -----------------------------------------------------------------------------
-- OBSERVACIONES
-- -----------------------------------------------------------------------------
create or replace function private.observations_before_insert()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  new.created_at := now();
  new.updated_at := now();
  if new.source <> 'simulated' or v_uid is not null or new.received_at_server is null then
    new.received_at_server := now();
  end if;

  if v_uid is not null then
    new.observer_id := v_uid;
    new.source := 'community';
    -- Toda observación nueva queda PENDIENTE / NO VERIFICADA (PROMPT §11.1).
    new.moderation_status := 'pending_review';
    new.moderation_note := null;
    new.moderated_by := null;
    new.moderated_at := null;
    new.published_at := null;
    new.public_photo_path := null;
    if not private.is_active_user() then
      raise exception 'Su cuenta no está habilitada para registrar observaciones' using errcode = '42501';
    end if;
    if new.station_id is not null and not private.has_active_assignment(new.station_id) then
      raise exception 'La estación no está asignada a su cuenta' using errcode = '42501';
    end if;
  end if;

  if new.station_id is not null and new.sector is null then
    select s.sector into new.sector from public.stations s where s.id = new.station_id;
  end if;

  if new.observed_at > now() + make_interval(mins => private.setting_numeric('validation.future_tolerance_minutes', 10)::int) then
    raise exception 'La fecha de observación está en el futuro' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger observations_before_insert before insert on public.observations
  for each row execute function private.observations_before_insert();

create or replace function private.observations_before_update()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.observer_id is distinct from old.observer_id
     or new.source is distinct from old.source
     or new.received_at_server is distinct from old.received_at_server
     or new.entered_at_client is distinct from old.entered_at_client
     or new.external_id is distinct from old.external_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Autor, origen y fechas de recepción no se pueden modificar' using errcode = '42501';
  end if;
  if private.change_reason() is null then
    raise exception 'Toda modificación requiere un motivo' using errcode = '23514';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger observations_before_update before update on public.observations
  for each row execute function private.observations_before_update();

create or replace function private.observations_after_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.observation_revisions (observation_id, previous_version, new_version, changed_by, reason)
  values (new.id, to_jsonb(old), to_jsonb(new), auth.uid(), private.change_reason());
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(),
          case when new.moderation_status is distinct from old.moderation_status
               then 'observation.moderated' else 'observation.updated' end,
          'observation', new.id::text,
          jsonb_build_object('reason', private.change_reason(),
                             'from', old.moderation_status, 'to', new.moderation_status));
  return null;
end;
$$;

create trigger observations_after_update after update on public.observations
  for each row execute function private.observations_after_update();

-- Las funciones de trigger no deben ser invocables directamente.
revoke all on function private.touch_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.handle_user_first_sign_in() from public;
revoke all on function private.profiles_guard() from public;
revoke all on function private.stations_before_write() from public;
revoke all on function private.assignments_before_write() from public;
revoke all on function private.audit_row() from public;
revoke all on function private.audit_setting() from public;
revoke all on function private.block_delete_unless_simulated() from public;
revoke all on function private.measurements_before_insert() from public;
revoke all on function private.measurements_after_insert() from public;
revoke all on function private.measurements_before_update() from public;
revoke all on function private.measurements_after_update() from public;
revoke all on function private.observations_before_insert() from public;
revoke all on function private.observations_before_update() from public;
revoke all on function private.observations_after_update() from public;
