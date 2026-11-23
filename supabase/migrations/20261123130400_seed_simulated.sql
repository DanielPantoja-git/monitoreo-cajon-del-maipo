-- =============================================================================
-- 05 · DATOS SIMULADOS (PROMPT §20)
-- Todo lo creado aquí tiene is_simulated = true o source = 'simulated'.
-- Valores ficticios: NO representan condiciones reales de San José de Maipo.
-- Coordenadas = centro aproximado de cada localidad (no viviendas).
-- Se eliminan con: select public.admin_purge_simulated_data();
-- =============================================================================

insert into public.stations (
  station_code, name, description, sector, latitude_public, longitude_public,
  gauge_type, gauge_capacity_mm, calibration_method, is_calibrated, status,
  is_active, is_public, is_simulated
) values
  ('SIM-01', 'Estación simulada Las Vertientes', 'DATOS SIMULADOS para pruebas.', 'Las Vertientes',
   -33.58, -70.46, 'Pluviómetro artesanal (simulado)', 120, 'Simulado: sin calibración real', false,
   'operational', true, true, true),
  ('SIM-02', 'Estación simulada San José centro', 'DATOS SIMULADOS para pruebas.', 'San José de Maipo',
   -33.64, -70.35, 'Pluviómetro artesanal (simulado)', 100, 'Simulado: sin calibración real', false,
   'operational', true, true, true),
  ('SIM-03', 'Estación simulada San Alfonso', 'DATOS SIMULADOS para pruebas.', 'San Alfonso',
   -33.73, -70.30, 'Pluviómetro artesanal (simulado)', 100, 'Simulado: sin calibración real', false,
   'operational', true, true, true),
  ('SIM-04', 'Estación simulada San Gabriel', 'DATOS SIMULADOS para pruebas.', 'San Gabriel',
   -33.78, -70.24, 'Nodo ESP32 simulado (balancín)', null, 'Simulado', false,
   'operational', true, true, true);

insert into public.devices (device_code, name, station_id, sensor_configuration, is_simulated, time_quality, last_seen_at)
select 'SIM-001', 'Nodo ESP32 simulado', s.id,
       '{"precipitation": "balancín (simulado)", "temperature": "sensor con protección solar (simulado)"}'::jsonb,
       true, 'ntp', date_trunc('hour', now())
from public.stations s where s.station_code = 'SIM-04';

-- Precipitación: 30 lecturas diarias por estación, intervalos 08:00 → 08:00 (hora de Chile)
with params as (
  select (now() at time zone 'America/Santiago')::date as today_cl
),
days as (
  select d, (d in (2, 3) or random() < 0.22) as wet from generate_series(0, 29) d
),
base as (
  select s.id as station_id,
         s.station_code,
         substring(s.station_code from 5)::int as idx,
         dv.d, dv.wet,
         (((p.today_cl - dv.d) + time '08:00') at time zone 'America/Santiago') as period_end,
         (((p.today_cl - dv.d - 1) + time '08:00') at time zone 'America/Santiago') as period_start,
         random() as r, random() as r2, random() as r3, random() as r4
  from public.stations s cross join params p cross join days dv
  where s.is_simulated
),
statused as (
  select b.*,
    case
      when b.station_code = 'SIM-02' and b.d = 3 then 'overflow'
      when b.station_code = 'SIM-03' and b.d = 2 then 'snow'
      when b.wet then case when b.r < 0.75 then 'quantified' when b.r < 0.88 then 'trace'
                           when b.r < 0.94 then 'zero' else 'not_measured' end
      else case when b.r < 0.74 then 'zero' when b.r < 0.86 then 'trace' when b.r < 0.93 then 'quantified'
                when b.r < 0.97 then 'not_measured' else 'doubtful' end
    end as st
  from base b
  where b.period_end <= now()
),
final as (
  select st2.*,
    case when st2.station_code = 'SIM-04' and st2.st in ('not_measured', 'doubtful') then 'zero' else st2.st end as status
  from statused st2
)
insert into public.measurements (
  variable_type, value, unit, measurement_status, measured_at, period_start, period_end,
  received_at_server, time_quality, station_id, source, device_id, external_id,
  precipitation_form, estimated_min_value, validation_status, notes
)
select 'precipitation',
       case f.status
         when 'quantified' then round(((0.4 + f.r2 * 18) * (1 + (f.idx - 1) * 0.18))::numeric, 1)
         when 'zero' then 0
       end,
       'mm', f.status::public.measurement_status, f.period_end, f.period_start, f.period_end,
       least(now(), f.period_end + case
         when f.station_code = 'SIM-04' then interval '3 minutes'
         when f.r3 < 0.08 then make_interval(hours => (20 + f.r4 * 30)::int)
         else make_interval(mins => (6 + f.r4 * 150)::int)
       end),
       case when f.station_code = 'SIM-04' then 'ntp' else 'client' end::public.time_quality,
       f.station_id, 'simulated',
       case when f.station_code = 'SIM-04' then (select id from public.devices where device_code = 'SIM-001') end,
       'sim-p-' || f.station_code || '-' || f.d,
       case f.status
         when 'quantified' then 'rain' when 'trace' then 'drizzle' when 'snow' then 'snow' when 'overflow' then 'rain'
       end::public.precipitation_form,
       case when f.status = 'overflow' then 100 end,
       case when f.status in ('doubtful', 'overflow') then 'pending_review' else 'validated' end::public.validation_status,
       case f.status
         when 'overflow' then 'Recipiente rebalsado. Valor mínimo estimado = capacidad conocida. (SIMULADO)'
         when 'snow' then 'Precipitación sólida observada; sin fusión documentada. (SIMULADO)'
       end
from final f;

-- Temperatura manual a la hora de lectura (estaciones comunitarias simuladas)
insert into public.measurements (
  variable_type, value, unit, measurement_status, measured_at, received_at_server,
  time_quality, station_id, source, external_id, validation_status, instrument_type, sensor_conditions
)
select 'temperature',
       round((9 - (substring(s.station_code from 5)::int - 1) * 1.6 + sin(d / 4.0) * 2.5 + (random() - 0.5) * 3)::numeric, 1),
       '°C', 'quantified', m.measured_at, m.received_at_server, 'client', s.id, 'simulated',
       'sim-t-' || s.station_code || '-' || d, 'validated',
       'Termómetro (simulado)', 'En abrigo ventilado (simulado)'
from public.measurements m
join public.stations s on s.id = m.station_id
cross join lateral (select substring(m.external_id from '([0-9]+)$')::int as d) dd
where m.source = 'simulated' and m.variable_type = 'precipitation'
  and s.station_code <> 'SIM-04' and m.measurement_status <> 'not_measured';

-- Temperatura horaria del nodo automático simulado (últimos 7 días)
insert into public.measurements (
  variable_type, value, unit, measurement_status, measured_at, received_at_server,
  time_quality, station_id, source, device_id, external_id, validation_status, sensor_conditions
)
select 'temperature',
       round((2.4 + sin(((extract(hour from t at time zone 'America/Santiago') - 9) / 24.0) * 2 * pi()) * 7
              + (random() - 0.5) * 1.5)::numeric, 1),
       '°C', 'quantified', t, t + interval '40 seconds', 'ntp', d.station_id, 'simulated', d.id,
       'sim-h-' || to_char(t at time zone 'UTC', 'YYYYMMDDHH24'), 'validated',
       'Sensor con protección contra radiación (simulado)'
from public.devices d
cross join generate_series(date_trunc('hour', now()) - interval '168 hours', date_trunc('hour', now()), interval '1 hour') t
where d.device_code = 'SIM-001';

-- Observaciones simuladas (una pendiente: NO debe verse en público)
with p as (select (now() at time zone 'America/Santiago')::date as today_cl)
insert into public.observations (
  category, description, observed_at, received_at_server, station_id, sector, source,
  moderation_status, published_at, moderation_note
)
select v.category::public.observation_category, v.description,
       ((p.today_cl - v.days_ago) + v.at_time) at time zone 'America/Santiago',
       ((p.today_cl - v.days_ago) + v.at_time) at time zone 'America/Santiago' + v.delay,
       s.id, s.sector, 'simulated', v.status::public.moderation_status,
       case when v.status in ('published_unverified', 'verified')
            then ((p.today_cl - v.days_ago) + v.at_time) at time zone 'America/Santiago' + v.delay + interval '30 minutes' end,
       'Dato simulado'
from p
cross join (values
  ('rockfall', 'Rocas sueltas en la berma del camino. Registro de prueba. (SIMULADO)', 1, time '13:50', interval '15 minutes', 'SIM-03', 'published_unverified'),
  ('river_flow_increase', 'Se observa mayor caudal en un estero respecto de la semana anterior. (SIMULADO)', 2, time '19:20', interval '11 minutes', 'SIM-02', 'verified'),
  ('snow', 'Nieve visible en laderas altas tras el último episodio. (SIMULADO)', 3, time '09:10', interval '2 hours 32 minutes', 'SIM-04', 'verified'),
  ('connectivity_issue', 'Sin señal móvil durante la mañana. (SIMULADO)', 1, time '07:30', interval '15 minutes', 'SIM-01', 'pending_review')
) as v(category, description, days_ago, at_time, delay, station_code, status)
join public.stations s on s.station_code = v.station_code;
