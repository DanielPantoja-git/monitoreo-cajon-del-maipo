-- =============================================================================
-- 01 · ESQUEMA BASE
-- Plataforma de Monitoreo Comunitario de San José de Maipo
-- Tipos, tablas, restricciones de integridad e índices (PROMPT §5, §6, §17).
-- =============================================================================

-- Esquema no expuesto por la API REST: funciones auxiliares de seguridad.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Tipos enumerados
-- -----------------------------------------------------------------------------
create type public.user_role as enum ('observer', 'admin');
create type public.account_status as enum ('invited', 'active', 'disabled');
create type public.measurement_source as enum ('community', 'automatic', 'simulated');
create type public.variable_type as enum ('precipitation', 'temperature');
create type public.measurement_status as enum (
  'quantified',             -- lectura con valor numérico
  'zero',                   -- revisado, sin precipitación medible (0 mm)
  'trace',                  -- traza: bajo la resolución del instrumento (NO es 0)
  'snow',                   -- nieve: solo valor si hubo fusión documentada
  'overflow',               -- rebalse: el total real es mayor que lo recogido
  'not_measured',           -- no se revisó el instrumento (NO es 0)
  'instrument_unavailable', -- dañado, ausente o fuera de servicio
  'doubtful'                -- ilegible o dudosa
);
create type public.validation_status as enum ('pending_review', 'validated', 'flagged', 'rejected');
create type public.time_quality as enum ('server', 'client', 'ntp', 'rtc', 'estimated', 'unknown');
create type public.precipitation_form as enum ('rain', 'drizzle', 'snow', 'hail', 'mixed', 'unknown');
create type public.observation_category as enum (
  'river_flow_increase', 'landslide', 'rockfall', 'water_accumulation',
  'road_damage', 'connectivity_issue', 'hail', 'snow', 'other'
);
create type public.moderation_status as enum (
  'pending_review', 'needs_clarification', 'published_unverified',
  'verified', 'rejected', 'marked_incorrect'
);
create type public.station_status as enum ('operational', 'maintenance', 'out_of_service', 'retired');

-- -----------------------------------------------------------------------------
-- profiles — identidad de cada persona (1:1 con auth.users)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete restrict,
  full_name       text check (char_length(full_name) <= 120),
  role            public.user_role not null default 'observer',
  account_status  public.account_status not null default 'invited',
  disabled_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint profiles_disabled_consistent
    check ((account_status = 'disabled') = (disabled_at is not null))
);
comment on table public.profiles is
  'Perfil de cada usuario. Rol y estado solo los cambia un administrador mediante funciones auditadas.';

-- -----------------------------------------------------------------------------
-- stations — puntos de medición (no confundir con usuarios)
-- -----------------------------------------------------------------------------
create table public.stations (
  id                  uuid primary key default gen_random_uuid(),
  station_code        text not null unique check (station_code ~ '^[A-Z0-9-]{2,20}$'),
  name                text not null check (char_length(name) between 2 and 120),
  description         text check (char_length(description) <= 2000),
  sector              text not null check (char_length(sector) between 2 and 80),
  -- Ubicación real: PRIVADA (solo administradores y observadores asignados, vía RPC).
  latitude_private    double precision check (latitude_private between -90 and 90),
  longitude_private   double precision check (longitude_private between -180 and 180),
  -- Ubicación generalizada: apta para publicación.
  latitude_public     double precision not null check (latitude_public between -90 and 90),
  longitude_public    double precision not null check (longitude_public between -180 and 180),
  elevation_m         numeric(6, 1) check (elevation_m between 0 and 7000),
  elevation_verified  boolean not null default false,
  gauge_type          text check (char_length(gauge_type) <= 120),
  gauge_capacity_mm   numeric(6, 1) check (gauge_capacity_mm > 0),
  calibration_method  text check (char_length(calibration_method) <= 1000),
  is_calibrated       boolean not null default false,
  installation_date   date,
  exposure_notes      text check (char_length(exposure_notes) <= 2000),
  installation_notes  text check (char_length(installation_notes) <= 2000),
  status              public.station_status not null default 'operational',
  is_active           boolean not null default true,
  is_public           boolean not null default true,
  is_simulated        boolean not null default false,
  created_by          uuid references public.profiles (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint stations_private_coords_pair
    check ((latitude_private is null) = (longitude_private is null))
);

-- -----------------------------------------------------------------------------
-- station_assignments — qué persona puede registrar en qué estación (con historial)
-- -----------------------------------------------------------------------------
create table public.station_assignments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id),
  station_id   uuid not null references public.stations (id),
  assigned_by  uuid references public.profiles (id),
  assigned_at  timestamptz not null default now(),
  revoked_at   timestamptz,
  revoked_by   uuid references public.profiles (id),
  is_active    boolean not null default true,
  notes        text check (char_length(notes) <= 500),
  constraint assignment_active_consistent check (is_active = (revoked_at is null)),
  constraint assignment_dates check (revoked_at is null or revoked_at >= assigned_at)
);
create unique index station_assignments_one_active
  on public.station_assignments (user_id, station_id) where is_active;
create index station_assignments_station_idx on public.station_assignments (station_id);

-- -----------------------------------------------------------------------------
-- devices — nodos ESP32 (credencial propia, nunca cuentas de personas)
-- -----------------------------------------------------------------------------
create table public.devices (
  id                     uuid primary key default gen_random_uuid(),
  device_code            text not null unique check (device_code ~ '^[A-Z0-9-]{3,32}$'),
  name                   text not null check (char_length(name) between 2 and 120),
  station_id             uuid not null references public.stations (id),
  -- Solo la representación protegida del secreto. La escribe una Edge Function.
  credential_hash        text,
  credential_rotated_at  timestamptz,
  sensor_configuration   jsonb not null default '{}'::jsonb,
  installed_at           date,
  last_seen_at           timestamptz,
  time_quality           public.time_quality,
  is_active              boolean not null default true,
  revoked_at             timestamptz,
  is_simulated           boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index devices_station_idx on public.devices (station_id);

-- -----------------------------------------------------------------------------
-- measurements — precipitación y temperatura (manual, automática o simulada)
-- -----------------------------------------------------------------------------
create table public.measurements (
  id                     uuid primary key default gen_random_uuid(),
  variable_type          public.variable_type not null,
  value                  numeric(7, 2),
  unit                   text not null,
  measurement_status     public.measurement_status not null,
  measured_at            timestamptz not null,          -- hora de lectura
  period_start           timestamptz,                   -- inicio del intervalo acumulado
  period_end             timestamptz,                   -- fin del intervalo acumulado
  entered_at_client      timestamptz,                   -- informativa (reloj del teléfono)
  received_at_server     timestamptz not null default now(), -- AUTORITATIVA
  timezone               text not null default 'America/Santiago',
  time_quality           public.time_quality not null default 'client',
  station_id             uuid not null references public.stations (id),
  source                 public.measurement_source not null,
  observer_id            uuid references public.profiles (id),  -- desde auth.uid(), nunca del formulario
  device_id              uuid references public.devices (id),
  external_id            text check (char_length(external_id) between 1 and 100), -- UUID cliente / message_id ESP32
  precipitation_form     public.precipitation_form,
  estimated_min_value    numeric(7, 2),                 -- límite inferior (rebalse)
  snow_melt_method       text check (char_length(snow_melt_method) <= 500),
  calibration_reference  text check (char_length(calibration_reference) <= 500),
  instrument_type        text check (char_length(instrument_type) <= 120),
  sensor_conditions      text check (char_length(sensor_conditions) <= 500),
  photo_path             text,
  validation_status      public.validation_status not null default 'pending_review',
  notes                  text check (char_length(notes) <= 2000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),

  constraint measurements_unit_matches_variable check (
    (variable_type = 'precipitation' and unit = 'mm')
    or (variable_type = 'temperature' and unit = '°C')
  ),
  constraint measurements_origin_identity check (
    (source = 'community' and observer_id is not null and device_id is null)
    or (source = 'automatic' and device_id is not null and observer_id is null)
    or (source = 'simulated')
  ),
  constraint measurements_status_valid_for_variable check (
    variable_type = 'precipitation'
    or measurement_status in ('quantified', 'not_measured', 'instrument_unavailable', 'doubtful')
  ),
  -- Ningún estado no cuantificable se convierte en número (PROMPT §6.4).
  -- (coalesce: un CHECK que evalúa NULL se considera válido en PostgreSQL)
  constraint measurements_value_matches_status check (
    coalesce(
      case measurement_status
        when 'quantified' then value is not null
        when 'zero'       then value is not null and value = 0
        when 'snow'       then value is null or (value >= 0 and snow_melt_method is not null)
        else value is null
      end,
      false
    )
  ),
  constraint measurements_quantified_precip_positive check (
    not (variable_type = 'precipitation' and measurement_status = 'quantified') or value > 0
  ),
  constraint measurements_temperature_physical check (
    variable_type <> 'temperature' or value is null or value between -60 and 60
  ),
  constraint measurements_estimated_min_only_overflow check (
    estimated_min_value is null or (measurement_status = 'overflow' and estimated_min_value >= 0)
  ),
  constraint measurements_precip_form_only_precip check (
    precipitation_form is null or variable_type = 'precipitation'
  ),
  -- Intervalos (PROMPT §6.3, §6.5)
  constraint measurements_period_pair check ((period_start is null) = (period_end is null)),
  constraint measurements_period_required_manual check (
    not (variable_type = 'precipitation' and source = 'community') or period_start is not null
  ),
  constraint measurements_period_not_inverted check (period_start is null or period_start < period_end),
  constraint measurements_reading_after_period check (period_end is null or measured_at >= period_end),
  constraint measurements_period_reasonable check (
    period_start is null or period_end - period_start <= interval '45 days'
  ),
  constraint measurements_temperature_no_period check (
    variable_type <> 'temperature' or period_start is null
  )
);

-- Idempotencia (PROMPT §8.4, §13.5): un reintento no crea una segunda medición.
create unique index measurements_client_external_id_key
  on public.measurements (external_id) where device_id is null and external_id is not null;
create unique index measurements_device_external_id_key
  on public.measurements (device_id, external_id) where device_id is not null and external_id is not null;

create index measurements_station_var_time_idx
  on public.measurements (station_id, variable_type, measured_at desc);
create index measurements_precip_period_idx
  on public.measurements (station_id, period_start, period_end)
  where variable_type = 'precipitation' and period_start is not null;
create index measurements_observer_idx on public.measurements (observer_id) where observer_id is not null;
create index measurements_device_idx on public.measurements (device_id) where device_id is not null;
create index measurements_received_idx on public.measurements (received_at_server desc);

-- -----------------------------------------------------------------------------
-- observations — reportes de terreno con moderación
-- -----------------------------------------------------------------------------
create table public.observations (
  id                  uuid primary key default gen_random_uuid(),
  category            public.observation_category not null,
  description         text not null check (char_length(description) between 3 and 2000),
  observed_at         timestamptz not null,
  entered_at_client   timestamptz,
  received_at_server  timestamptz not null default now(),
  station_id          uuid references public.stations (id),
  sector              text check (char_length(sector) <= 80),
  location_note       text check (char_length(location_note) <= 200),
  observer_id         uuid references public.profiles (id),
  source              public.measurement_source not null default 'community',
  external_id         text check (char_length(external_id) between 1 and 100),
  photo_path          text,  -- original, bucket privado
  public_photo_path   text,  -- versión sin EXIF/GPS, solo tras aprobación
  moderation_status   public.moderation_status not null default 'pending_review',
  moderation_note     text check (char_length(moderation_note) <= 1000),
  moderated_by        uuid references public.profiles (id),
  moderated_at        timestamptz,
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint observations_identity check (source <> 'community' or observer_id is not null),
  constraint observations_location check (station_id is not null or sector is not null),
  constraint observations_published_has_date check (
    moderation_status not in ('published_unverified', 'verified') or published_at is not null
  )
);
create unique index observations_external_id_key
  on public.observations (external_id) where external_id is not null;
create index observations_public_idx on public.observations (moderation_status, observed_at desc);
create index observations_observer_idx on public.observations (observer_id) where observer_id is not null;
create index observations_station_idx on public.observations (station_id) where station_id is not null;

-- -----------------------------------------------------------------------------
-- device_events — bitácora técnica de cada dispositivo
-- -----------------------------------------------------------------------------
create table public.device_events (
  id               bigint generated always as identity primary key,
  device_id        uuid not null references public.devices (id),
  event_type       text not null check (event_type ~ '^[a-z_]{2,40}$'),
  event_timestamp  timestamptz,
  received_at      timestamptz not null default now(),
  description      text check (char_length(description) <= 1000),
  metadata         jsonb not null default '{}'::jsonb
);
create index device_events_device_idx on public.device_events (device_id, received_at desc);

-- -----------------------------------------------------------------------------
-- Revisiones (versionado; nunca se sobrescribe en silencio — PROMPT §16)
-- -----------------------------------------------------------------------------
create table public.measurement_revisions (
  id                bigint generated always as identity primary key,
  measurement_id    uuid not null references public.measurements (id) on delete cascade,
  previous_version  jsonb not null,
  new_version       jsonb not null,
  changed_by        uuid references public.profiles (id),
  reason            text not null check (char_length(reason) between 3 and 1000),
  changed_at        timestamptz not null default now()
);
create index measurement_revisions_measurement_idx on public.measurement_revisions (measurement_id);
create index measurement_revisions_changed_by_idx on public.measurement_revisions (changed_by);

create table public.observation_revisions (
  id                bigint generated always as identity primary key,
  observation_id    uuid not null references public.observations (id) on delete cascade,
  previous_version  jsonb not null,
  new_version       jsonb not null,
  changed_by        uuid references public.profiles (id),
  reason            text not null check (char_length(reason) between 3 and 1000),
  changed_at        timestamptz not null default now()
);
create index observation_revisions_observation_idx on public.observation_revisions (observation_id);
create index observation_revisions_changed_by_idx on public.observation_revisions (changed_by);

-- -----------------------------------------------------------------------------
-- audit_logs — bitácora administrativa (solo inserción desde funciones seguras)
-- -----------------------------------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid references public.profiles (id),
  action       text not null check (action ~ '^[a-z_]+\.[a-z_]+$'),
  entity_type  text not null,
  entity_id    text,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_actor_idx on public.audit_logs (actor_id);

-- -----------------------------------------------------------------------------
-- system_settings — parámetros configurables (rangos de validación, etc.)
-- -----------------------------------------------------------------------------
create table public.system_settings (
  key          text primary key check (key ~ '^[a-z0-9_.]+$'),
  value        jsonb not null,
  description  text,
  updated_by   uuid references public.profiles (id),
  updated_at   timestamptz not null default now()
);

insert into public.system_settings (key, value, description) values
  ('validation.precipitation_mm_max', '300', 'Máximo de precipitación por lectura antes de marcar para revisión (mm).'),
  ('validation.temperature_c_min', '-30', 'Temperatura mínima aceptada sin revisión (°C).'),
  ('validation.temperature_c_max', '45', 'Temperatura máxima aceptada sin revisión (°C).'),
  ('validation.future_tolerance_minutes', '10', 'Tolerancia para fechas de medición en el futuro (desfase de relojes).');

-- Índices para claves foráneas restantes
create index stations_created_by_idx on public.stations (created_by);
create index station_assignments_assigned_by_idx on public.station_assignments (assigned_by);
create index station_assignments_revoked_by_idx on public.station_assignments (revoked_by);
create index observations_moderated_by_idx on public.observations (moderated_by);
create index system_settings_updated_by_idx on public.system_settings (updated_by);
