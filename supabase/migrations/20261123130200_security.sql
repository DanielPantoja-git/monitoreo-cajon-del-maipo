-- =============================================================================
-- 03 · SEGURIDAD: RLS + PRIVILEGIOS POR COLUMNA
-- Principio de mínimo privilegio (PROMPT §18). Se revocan los privilegios por
-- defecto y se otorga explícitamente solo lo necesario.
--   anon          = visitante sin sesión
--   authenticated = observador o administrador (el rol real se verifica en RLS)
-- =============================================================================

-- Habilitar RLS en todas las tablas expuestas
alter table public.profiles              enable row level security;
alter table public.stations              enable row level security;
alter table public.station_assignments   enable row level security;
alter table public.devices               enable row level security;
alter table public.measurements          enable row level security;
alter table public.observations          enable row level security;
alter table public.device_events         enable row level security;
alter table public.measurement_revisions enable row level security;
alter table public.observation_revisions enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.system_settings       enable row level security;

-- Partir de cero: sin privilegios para clientes
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;   -- nada más

create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

create policy profiles_update_own_name on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- stations — columnas públicas solamente (sin coordenadas privadas).
-- Las coordenadas reales se obtienen con la RPC get_my_stations().
-- -----------------------------------------------------------------------------
grant select (
  id, station_code, name, description, sector, latitude_public, longitude_public,
  elevation_m, elevation_verified, gauge_type, gauge_capacity_mm, calibration_method,
  is_calibrated, installation_date, exposure_notes, status, is_active, is_public,
  is_simulated, created_at, updated_at
) on public.stations to anon, authenticated;
grant insert, update on public.stations to authenticated;  -- RLS: solo admin

create policy stations_select_public on public.stations
  for select to anon, authenticated
  using (
    is_public
    or (select private.is_admin())
    or private.has_active_assignment(id)
  );

create policy stations_insert_admin on public.stations
  for insert to authenticated with check ((select private.is_admin()));
create policy stations_update_admin on public.stations
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- station_assignments
-- -----------------------------------------------------------------------------
grant select on public.station_assignments to authenticated;
grant insert (user_id, station_id, notes) on public.station_assignments to authenticated;
grant update (is_active, notes) on public.station_assignments to authenticated;

create policy assignments_select_own_or_admin on public.station_assignments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy assignments_insert_admin on public.station_assignments
  for insert to authenticated with check ((select private.is_admin()));
create policy assignments_update_admin on public.station_assignments
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- devices — el hash de la credencial nunca es legible por clientes
-- -----------------------------------------------------------------------------
grant select (
  id, device_code, name, station_id, sensor_configuration, installed_at,
  last_seen_at, time_quality, is_active, revoked_at, is_simulated, created_at, updated_at
) on public.devices to authenticated;
grant select (id, device_code, name, station_id, last_seen_at, time_quality, is_active, is_simulated)
  on public.devices to anon;
grant insert (device_code, name, station_id, sensor_configuration, installed_at, is_active, is_simulated)
  on public.devices to authenticated;
grant update (name, station_id, sensor_configuration, installed_at, is_active, revoked_at)
  on public.devices to authenticated;

create policy devices_select_public on public.devices
  for select to anon, authenticated
  using (
    (is_active and exists (select 1 from public.stations s where s.id = station_id and s.is_public))
    or (select private.is_admin())
  );
create policy devices_insert_admin on public.devices
  for insert to authenticated with check ((select private.is_admin()));
create policy devices_update_admin on public.devices
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- device_events — solo administración
-- -----------------------------------------------------------------------------
grant select on public.device_events to authenticated;
create policy device_events_select_admin on public.device_events
  for select to authenticated using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- measurements
-- Visitante: sin observer_id, external_id, entered_at_client ni photo_path.
-- Observador: además observer_id (para filtrar "mis registros").
-- No existe UPDATE/DELETE para clientes: las correcciones van por RPC auditada.
-- -----------------------------------------------------------------------------
grant select (
  id, variable_type, value, unit, measurement_status, measured_at, period_start,
  period_end, received_at_server, timezone, time_quality, station_id, source,
  device_id, precipitation_form, estimated_min_value, snow_melt_method,
  calibration_reference, instrument_type, sensor_conditions, validation_status,
  notes, created_at, updated_at
) on public.measurements to anon;

grant select (
  id, variable_type, value, unit, measurement_status, measured_at, period_start,
  period_end, received_at_server, timezone, time_quality, station_id, source,
  device_id, precipitation_form, estimated_min_value, snow_melt_method,
  calibration_reference, instrument_type, sensor_conditions, validation_status,
  notes, created_at, updated_at, observer_id, external_id, entered_at_client
) on public.measurements to authenticated;

-- Columnas que un observador puede enviar. NO incluye observer_id, source,
-- device_id, validation_status ni received_at_server (los fija el servidor).
grant insert (
  variable_type, value, unit, measurement_status, measured_at, period_start,
  period_end, entered_at_client, timezone, time_quality, station_id, external_id,
  precipitation_form, estimated_min_value, snow_melt_method, calibration_reference,
  instrument_type, sensor_conditions, photo_path, notes
) on public.measurements to authenticated;

create policy measurements_select_public on public.measurements
  for select to anon, authenticated
  using (
    validation_status <> 'rejected'
    and exists (select 1 from public.stations s where s.id = station_id and s.is_public)
  );
create policy measurements_select_own on public.measurements
  for select to authenticated
  using (observer_id = (select auth.uid()));
create policy measurements_select_admin on public.measurements
  for select to authenticated
  using ((select private.is_admin()));

create policy measurements_insert_assigned on public.measurements
  for insert to authenticated
  with check (
    observer_id = (select auth.uid())
    and source = 'community'
    and (select private.is_active_user())
    and private.has_active_assignment(station_id)
  );

-- -----------------------------------------------------------------------------
-- observations — el público solo ve las publicadas, con su estado visible
-- -----------------------------------------------------------------------------
grant select (
  id, category, description, observed_at, received_at_server, station_id, sector,
  location_note, source, public_photo_path, moderation_status, published_at, created_at
) on public.observations to anon;

grant select (
  id, category, description, observed_at, received_at_server, station_id, sector,
  location_note, source, public_photo_path, moderation_status, published_at, created_at,
  observer_id, external_id, entered_at_client, photo_path, moderation_note,
  moderated_at, updated_at
) on public.observations to authenticated;

grant insert (
  category, description, observed_at, entered_at_client, station_id, sector,
  location_note, external_id, photo_path
) on public.observations to authenticated;

create policy observations_select_published on public.observations
  for select to anon, authenticated
  using (
    moderation_status in ('published_unverified', 'verified')
    and (station_id is null or exists (select 1 from public.stations s where s.id = station_id and s.is_public))
  );
create policy observations_select_own on public.observations
  for select to authenticated using (observer_id = (select auth.uid()));
create policy observations_select_admin on public.observations
  for select to authenticated using ((select private.is_admin()));

create policy observations_insert_active on public.observations
  for insert to authenticated
  with check (
    observer_id = (select auth.uid())
    and source = 'community'
    and (select private.is_active_user())
    and (station_id is null or private.has_active_assignment(station_id))
  );

-- -----------------------------------------------------------------------------
-- Revisiones y bitácora — solo lectura (admin, o el autor de lo revisado)
-- -----------------------------------------------------------------------------
grant select on public.measurement_revisions to authenticated;
grant select on public.observation_revisions to authenticated;
grant select on public.audit_logs to authenticated;

create policy measurement_revisions_select on public.measurement_revisions
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (select 1 from public.measurements m
               where m.id = measurement_id and m.observer_id = (select auth.uid()))
  );
create policy observation_revisions_select on public.observation_revisions
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (select 1 from public.observations o
               where o.id = observation_id and o.observer_id = (select auth.uid()))
  );
create policy audit_logs_select_admin on public.audit_logs
  for select to authenticated using ((select private.is_admin()));

-- -----------------------------------------------------------------------------
-- system_settings — lectura pública (el cliente valida con los mismos rangos)
-- -----------------------------------------------------------------------------
grant select (key, value, description, updated_at) on public.system_settings to anon, authenticated;
grant update (value) on public.system_settings to authenticated;

create policy system_settings_select on public.system_settings
  for select to anon, authenticated using (true);
create policy system_settings_update_admin on public.system_settings
  for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
