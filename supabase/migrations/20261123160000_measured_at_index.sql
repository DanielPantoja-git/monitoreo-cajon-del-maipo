-- =============================================================================
-- 10 · Fase 5 — Índice para consultas públicas por rango de fechas
-- (panel, historial y gráficos filtran por measured_at en todas las estaciones)
-- =============================================================================
create index if not exists measurements_measured_at_idx on public.measurements (measured_at desc);
create index if not exists observations_observed_at_idx on public.observations (observed_at desc);
