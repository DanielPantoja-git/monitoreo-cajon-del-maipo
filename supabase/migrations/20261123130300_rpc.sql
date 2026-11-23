-- =============================================================================
-- 04 · FUNCIONES RPC
-- Operaciones privilegiadas con verificación de rol, motivo obligatorio y
-- auditoría. Son SECURITY DEFINER: cada una valida explícitamente al llamador.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Estaciones con ubicación exacta: solo asignadas (observador) o todas (admin)
-- -----------------------------------------------------------------------------
create or replace function public.get_my_stations()
returns table (
  id uuid, station_code text, name text, sector text, description text,
  latitude_private double precision, longitude_private double precision,
  latitude_public double precision, longitude_public double precision,
  elevation_m numeric, gauge_type text, gauge_capacity_mm numeric,
  calibration_method text, is_calibrated boolean, exposure_notes text,
  installation_notes text, status public.station_status, is_active boolean,
  is_simulated boolean, assigned_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.station_code, s.name, s.sector, s.description,
         s.latitude_private, s.longitude_private, s.latitude_public, s.longitude_public,
         s.elevation_m, s.gauge_type, s.gauge_capacity_mm, s.calibration_method,
         s.is_calibrated, s.exposure_notes, s.installation_notes, s.status,
         s.is_active, s.is_simulated, a.assigned_at
  from public.stations s
  left join public.station_assignments a
    on a.station_id = s.id and a.user_id = auth.uid() and a.is_active
  where private.is_active_user()
    and (a.id is not null or private.is_admin())
  order by s.sector, s.name;
$$;

-- -----------------------------------------------------------------------------
-- Corrección de mediciones (admin). Conserva versión anterior y motivo.
-- -----------------------------------------------------------------------------
create or replace function public.admin_correct_measurement(
  p_measurement_id uuid, p_changes jsonb, p_reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_allowed text[] := array['value', 'measurement_status', 'measured_at', 'period_start',
    'period_end', 'precipitation_form', 'estimated_min_value', 'snow_melt_method',
    'calibration_reference', 'instrument_type', 'sensor_conditions', 'notes', 'validation_status'];
  v_key text;
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede corregir mediciones' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Debe indicar el motivo de la corrección' using errcode = '23514';
  end if;
  for v_key in select jsonb_object_keys(p_changes) loop
    if not v_key = any (v_allowed) then
      raise exception 'Campo no corregible: %', v_key using errcode = '42501';
    end if;
  end loop;

  perform set_config('app.change_reason', btrim(p_reason), true);
  update public.measurements m set
    value                 = case when p_changes ? 'value' then (p_changes ->> 'value')::numeric else m.value end,
    measurement_status    = case when p_changes ? 'measurement_status' then (p_changes ->> 'measurement_status')::public.measurement_status else m.measurement_status end,
    measured_at           = case when p_changes ? 'measured_at' then (p_changes ->> 'measured_at')::timestamptz else m.measured_at end,
    period_start          = case when p_changes ? 'period_start' then (p_changes ->> 'period_start')::timestamptz else m.period_start end,
    period_end            = case when p_changes ? 'period_end' then (p_changes ->> 'period_end')::timestamptz else m.period_end end,
    precipitation_form    = case when p_changes ? 'precipitation_form' then (p_changes ->> 'precipitation_form')::public.precipitation_form else m.precipitation_form end,
    estimated_min_value   = case when p_changes ? 'estimated_min_value' then (p_changes ->> 'estimated_min_value')::numeric else m.estimated_min_value end,
    snow_melt_method      = case when p_changes ? 'snow_melt_method' then p_changes ->> 'snow_melt_method' else m.snow_melt_method end,
    calibration_reference = case when p_changes ? 'calibration_reference' then p_changes ->> 'calibration_reference' else m.calibration_reference end,
    instrument_type       = case when p_changes ? 'instrument_type' then p_changes ->> 'instrument_type' else m.instrument_type end,
    sensor_conditions     = case when p_changes ? 'sensor_conditions' then p_changes ->> 'sensor_conditions' else m.sensor_conditions end,
    notes                 = case when p_changes ? 'notes' then p_changes ->> 'notes' else m.notes end,
    validation_status     = case when p_changes ? 'validation_status' then (p_changes ->> 'validation_status')::public.validation_status else m.validation_status end
  where m.id = p_measurement_id;
  if not found then
    raise exception 'Medición no encontrada' using errcode = 'P0002';
  end if;
  perform set_config('app.change_reason', '', true);
end;
$$;

create or replace function public.admin_set_measurement_validation(
  p_measurement_id uuid, p_status public.validation_status, p_reason text
)
returns void
language sql security definer set search_path = ''
as $$
  select public.admin_correct_measurement(
    p_measurement_id, jsonb_build_object('validation_status', p_status), p_reason);
$$;

-- -----------------------------------------------------------------------------
-- Moderación de observaciones (admin)
-- -----------------------------------------------------------------------------
create or replace function public.admin_moderate_observation(
  p_observation_id uuid, p_status public.moderation_status, p_reason text,
  p_public_photo_path text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede moderar observaciones' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Debe indicar el motivo' using errcode = '23514';
  end if;

  perform set_config('app.change_reason', btrim(p_reason), true);
  update public.observations o set
    moderation_status = p_status,
    moderation_note   = btrim(p_reason),
    moderated_by      = auth.uid(),
    moderated_at      = now(),
    published_at      = case
                          when p_status in ('published_unverified', 'verified') then coalesce(o.published_at, now())
                          else null
                        end,
    public_photo_path = case
                          when p_status in ('published_unverified', 'verified') then coalesce(p_public_photo_path, o.public_photo_path)
                          else null
                        end
  where o.id = p_observation_id;
  if not found then
    raise exception 'Observación no encontrada' using errcode = 'P0002';
  end if;
  perform set_config('app.change_reason', '', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- Gestión de cuentas (admin). Desactivar revoca las sesiones y conserva todo
-- el historial; es reversible.
-- -----------------------------------------------------------------------------
create or replace function public.admin_set_account_status(
  p_user_id uuid, p_status public.account_status, p_reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.account_status;
  v_role public.user_role;
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede cambiar el estado de una cuenta' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Debe indicar el motivo' using errcode = '23514';
  end if;
  if p_status = 'invited' then
    raise exception 'Estado no asignable manualmente' using errcode = '23514';
  end if;

  select account_status, role into v_old, v_role from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Usuario no encontrado' using errcode = 'P0002';
  end if;

  if p_status = 'disabled' and v_role = 'admin' and not exists (
    select 1 from public.profiles
    where role = 'admin' and account_status = 'active' and id <> p_user_id
  ) then
    raise exception 'No se puede desactivar al último administrador activo' using errcode = '23514';
  end if;

  update public.profiles set
    account_status = p_status,
    disabled_at = case when p_status = 'disabled' then now() else null end
  where id = p_user_id;

  if p_status = 'disabled' then
    -- Revocar sesiones: los tokens de refresco dejan de servir. Los tokens de
    -- acceso vigentes ya no pasan las políticas RLS (account_status <> active).
    delete from auth.refresh_tokens where user_id = p_user_id::text;
    delete from auth.sessions where user_id = p_user_id;
  end if;

  perform private.log_audit(
    case when p_status = 'disabled' then 'user.disabled' else 'user.reactivated' end,
    'profile', p_user_id::text,
    jsonb_build_object('from', v_old, 'to', p_status, 'reason', btrim(p_reason)));
end;
$$;

create or replace function public.admin_set_role(
  p_user_id uuid, p_role public.user_role, p_reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.user_role;
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede cambiar roles' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Debe indicar el motivo' using errcode = '23514';
  end if;
  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'Usuario no encontrado' using errcode = 'P0002';
  end if;
  if v_old = 'admin' and p_role <> 'admin' and not exists (
    select 1 from public.profiles
    where role = 'admin' and account_status = 'active' and id <> p_user_id
  ) then
    raise exception 'No se puede quitar el rol al último administrador activo' using errcode = '23514';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  perform private.log_audit('user.role_changed', 'profile', p_user_id::text,
    jsonb_build_object('from', v_old, 'to', p_role, 'reason', btrim(p_reason)));
end;
$$;

-- Revocar sesiones sin desactivar la cuenta (p. ej., teléfono perdido).
create or replace function public.admin_revoke_sessions(p_user_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede revocar sesiones' using errcode = '42501';
  end if;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
  delete from auth.sessions where user_id = p_user_id;
  perform private.log_audit('user.sessions_revoked', 'profile', p_user_id::text,
    jsonb_build_object('reason', btrim(coalesce(p_reason, ''))));
end;
$$;

-- -----------------------------------------------------------------------------
-- Limpieza de datos simulados sin tocar datos reales (PROMPT §20)
-- -----------------------------------------------------------------------------
create or replace function public.admin_purge_simulated_data()
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_m int; v_o int; v_a int; v_d int; v_s int;
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede limpiar datos simulados' using errcode = '42501';
  end if;

  -- Seguridad: no borrar estaciones simuladas que tengan datos reales asociados.
  if exists (
    select 1 from public.measurements m join public.stations s on s.id = m.station_id
    where s.is_simulated and m.source <> 'simulated'
  ) or exists (
    select 1 from public.observations o join public.stations s on s.id = o.station_id
    where s.is_simulated and o.source <> 'simulated'
  ) then
    raise exception 'Hay datos reales asociados a estaciones simuladas; revise antes de limpiar' using errcode = '23514';
  end if;

  delete from public.measurements where source = 'simulated';
  get diagnostics v_m = row_count;
  delete from public.observations where source = 'simulated';
  get diagnostics v_o = row_count;
  delete from public.device_events e using public.devices d where e.device_id = d.id and d.is_simulated;
  delete from public.station_assignments a using public.stations s where a.station_id = s.id and s.is_simulated;
  get diagnostics v_a = row_count;
  delete from public.devices where is_simulated;
  get diagnostics v_d = row_count;
  delete from public.stations where is_simulated;
  get diagnostics v_s = row_count;

  perform private.log_audit('simulated_data.purged', 'system', null,
    jsonb_build_object('measurements', v_m, 'observations', v_o, 'assignments', v_a,
                       'devices', v_d, 'stations', v_s));
  return jsonb_build_object('measurements', v_m, 'observations', v_o, 'assignments', v_a,
                            'devices', v_d, 'stations', v_s);
end;
$$;

-- -----------------------------------------------------------------------------
-- Permisos de ejecución: nunca para visitantes.
-- -----------------------------------------------------------------------------
revoke all on function public.get_my_stations() from public, anon;
revoke all on function public.admin_correct_measurement(uuid, jsonb, text) from public, anon;
revoke all on function public.admin_set_measurement_validation(uuid, public.validation_status, text) from public, anon;
revoke all on function public.admin_moderate_observation(uuid, public.moderation_status, text, text) from public, anon;
revoke all on function public.admin_set_account_status(uuid, public.account_status, text) from public, anon;
revoke all on function public.admin_set_role(uuid, public.user_role, text) from public, anon;
revoke all on function public.admin_revoke_sessions(uuid, text) from public, anon;
revoke all on function public.admin_purge_simulated_data() from public, anon;

grant execute on function public.get_my_stations() to authenticated;
grant execute on function public.admin_correct_measurement(uuid, jsonb, text) to authenticated;
grant execute on function public.admin_set_measurement_validation(uuid, public.validation_status, text) to authenticated;
grant execute on function public.admin_moderate_observation(uuid, public.moderation_status, text, text) to authenticated;
grant execute on function public.admin_set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.admin_set_role(uuid, public.user_role, text) to authenticated;
grant execute on function public.admin_revoke_sessions(uuid, text) to authenticated;
grant execute on function public.admin_purge_simulated_data() to authenticated;
