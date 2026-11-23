-- =============================================================================
-- 11 · Fase 8 — Administración y auditoría
--  a) Bitácora de estaciones con los campos modificados (antes/después).
--  b) get_my_stations entrega todos los campos editables (admin).
--  c) Bucket PÚBLICO para fotos aprobadas (solo escribe la Edge Function).
-- =============================================================================

-- a) Diferencias en la bitácora de estaciones ---------------------------------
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
  elsif v_entity = 'station' and tg_op = 'UPDATE' then
    -- Registrar cambios de ubicación o instalación (PROMPT §6.2): campo, antes y después.
    select coalesce(jsonb_object_agg(o.key, jsonb_build_object('antes', o.value, 'despues', n.value)), '{}'::jsonb)
      into v_meta
      from jsonb_each(to_jsonb(old)) o
      join jsonb_each(to_jsonb(new)) n using (key)
     where o.value is distinct from n.value and o.key <> 'updated_at';
    v_meta := jsonb_build_object('cambios', v_meta);
  elsif v_entity = 'device' and tg_op = 'UPDATE' then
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
revoke all on function private.audit_row() from public;

-- b) Estaciones con todos los campos (cambia el tipo de retorno → recrear) -------
drop function if exists public.get_my_stations();
create function public.get_my_stations()
returns table (
  id uuid, station_code text, name text, sector text, description text,
  latitude_private double precision, longitude_private double precision,
  latitude_public double precision, longitude_public double precision,
  elevation_m numeric, elevation_verified boolean, gauge_type text, gauge_capacity_mm numeric,
  calibration_method text, is_calibrated boolean, installation_date date, exposure_notes text,
  installation_notes text, status public.station_status, is_active boolean, is_public boolean,
  is_simulated boolean, assigned_at timestamptz, updated_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.station_code, s.name, s.sector, s.description,
         s.latitude_private, s.longitude_private, s.latitude_public, s.longitude_public,
         s.elevation_m, s.elevation_verified, s.gauge_type, s.gauge_capacity_mm, s.calibration_method,
         s.is_calibrated, s.installation_date, s.exposure_notes, s.installation_notes, s.status,
         s.is_active, s.is_public, s.is_simulated, a.assigned_at, s.updated_at
  from public.stations s
  left join public.station_assignments a
    on a.station_id = s.id and a.user_id = auth.uid() and a.is_active
  where private.is_active_user()
    and (a.id is not null or private.is_admin())
  order by s.sector, s.name;
$$;
revoke all on function public.get_my_stations() from public, anon;
grant execute on function public.get_my_stations() to authenticated;

-- c) Fotos públicas (aprobadas y verificadas sin metadatos) ----------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-public', 'photos-public', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;
-- Sin políticas de escritura para clientes: solo la Edge Function (service_role)
-- copia allí una foto tras verificar que no contiene EXIF/GPS.
