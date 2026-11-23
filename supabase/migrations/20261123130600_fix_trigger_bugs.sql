-- =============================================================================
-- 07 · Correcciones detectadas por supabase/tests/security_and_rules.sql
--  P9      Período invertido: tstzrange() fallaba antes del CHECK con un error
--          críptico. Ahora se valida explícitamente con mensaje claro.
--  P11/P15 v_flags || 'texto' se interpretaba como literal de arreglo y fallaba,
--          bloqueando el guardado. Ahora se usa array_append().
--  C6      block_delete_unless_simulated: CASE resolvía columnas de otras
--          tablas (old.is_simulated en measurements). Ahora usa IF por tabla.
-- =============================================================================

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

  -- Intervalo: validación explícita con mensaje claro (antes de usar tstzrange).
  if new.period_start is not null and new.period_end is not null
     and new.period_start >= new.period_end then
    raise exception 'El inicio del período debe ser anterior al fin del período' using errcode = '23514';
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
      v_flags := array_append(v_flags, 'valor sobre el máximo configurado');
    elsif new.variable_type = 'temperature'
       and (new.value < private.setting_numeric('validation.temperature_c_min', -30)
            or new.value > private.setting_numeric('validation.temperature_c_max', 45)) then
      v_flags := array_append(v_flags, 'temperatura fuera del rango configurado');
    end if;
  end if;

  -- Superposición de intervalos en la misma estación y mismo instrumento/origen.
  if new.variable_type = 'precipitation' and new.period_start is not null and new.period_end is not null
     and exists (
    select 1 from public.measurements m
    where m.station_id = new.station_id
      and m.variable_type = 'precipitation'
      and m.source = new.source
      and m.device_id is not distinct from new.device_id
      and m.validation_status <> 'rejected'
      and m.period_start is not null
      and tstzrange(m.period_start, m.period_end) && tstzrange(new.period_start, new.period_end)
  ) then
    v_flags := array_append(v_flags, 'intervalo superpuesto con otra lectura de la estación');
  end if;

  if coalesce(array_length(v_flags, 1), 0) > 0 and new.validation_status <> 'rejected' then
    new.validation_status := 'flagged';
    new.notes := concat_ws(E'\n', new.notes, '[Sistema] Marcado para revisión: ' || array_to_string(v_flags, '; '));
  end if;

  return new;
end;
$$;

create or replace function private.block_delete_unless_simulated()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  v_simulated boolean := false;
begin
  if tg_table_name in ('measurements', 'observations') then
    v_simulated := (to_jsonb(old) ->> 'source') = 'simulated';
  elsif tg_table_name in ('stations', 'devices') then
    v_simulated := coalesce((to_jsonb(old) ->> 'is_simulated')::boolean, false);
  elsif tg_table_name = 'station_assignments' then
    v_simulated := exists (
      select 1 from public.stations s
      where s.id = (to_jsonb(old) ->> 'station_id')::uuid and s.is_simulated
    );
  end if;

  if not coalesce(v_simulated, false) then
    raise exception 'Los registros históricos no se eliminan (tabla %)', tg_table_name using errcode = '42501';
  end if;
  return old;
end;
$$;

revoke all on function private.measurements_before_insert() from public;
revoke all on function private.block_delete_unless_simulated() from public;
