-- =============================================================================
-- 06 · Consolidación de políticas SELECT (recomendación del advisor de rendimiento)
-- Una sola política permisiva por rol y acción. Misma semántica que antes.
-- =============================================================================

drop policy measurements_select_public on public.measurements;
drop policy measurements_select_own on public.measurements;
drop policy measurements_select_admin on public.measurements;

create policy measurements_select_anon on public.measurements
  for select to anon
  using (
    validation_status <> 'rejected'
    and exists (select 1 from public.stations s where s.id = station_id and s.is_public)
  );

create policy measurements_select_authenticated on public.measurements
  for select to authenticated
  using (
    (validation_status <> 'rejected'
      and exists (select 1 from public.stations s where s.id = station_id and s.is_public))
    or observer_id = (select auth.uid())
    or (select private.is_admin())
  );

drop policy observations_select_published on public.observations;
drop policy observations_select_own on public.observations;
drop policy observations_select_admin on public.observations;

create policy observations_select_anon on public.observations
  for select to anon
  using (
    moderation_status in ('published_unverified', 'verified')
    and (station_id is null or exists (select 1 from public.stations s where s.id = station_id and s.is_public))
  );

create policy observations_select_authenticated on public.observations
  for select to authenticated
  using (
    (moderation_status in ('published_unverified', 'verified')
      and (station_id is null or exists (select 1 from public.stations s where s.id = station_id and s.is_public)))
    or observer_id = (select auth.uid())
    or (select private.is_admin())
  );
