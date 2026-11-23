-- Limpieza de la prueba E2E de la Fase 8 (cuentas e2e, sus registros, fotos de
-- ambos buckets y estaciones E2E-*). Las protecciones contra borrado se
-- desactivan SOLO dentro de esta transacción.
begin;
set local storage.allow_delete_query = 'true';
alter table public.measurements disable trigger measurements_no_delete;
alter table public.observations disable trigger observations_no_delete;
alter table public.stations disable trigger stations_no_delete;
alter table public.system_settings disable trigger system_settings_audit;

create temp table e2e_users on commit drop as
  select unnest(array['e2e00000-0000-4000-8000-0000000000c3', 'e2e00000-0000-4000-8000-0000000000a1']::uuid[]) as id;
create temp table e2e_obs on commit drop as
  select id from public.observations where observer_id in (select id from e2e_users);
create temp table e2e_meas on commit drop as
  select id from public.measurements where observer_id in (select id from e2e_users);
create temp table e2e_st on commit drop as
  select id from public.stations where station_code like 'E2E-%';

delete from storage.objects where bucket_id = 'photos-original'
  and split_part(name, '/', 1) in (select id::text from e2e_users);
delete from storage.objects where bucket_id = 'photos-public'
  and replace(name, '.jpg', '') in (select id::text from e2e_obs);

delete from public.audit_logs
 where actor_id in (select id from e2e_users)
    or entity_id in (select id::text from e2e_users)
    or entity_id in (select id::text from e2e_obs)
    or entity_id in (select id::text from e2e_meas)
    or entity_id in (select id::text from e2e_st)
    or metadata->>'user_id' in (select id::text from e2e_users);
delete from public.measurements where id in (select id from e2e_meas);
delete from public.observations where id in (select id from e2e_obs);
delete from public.station_assignments where user_id in (select id from e2e_users) or station_id in (select id from e2e_st);
delete from public.stations where id in (select id from e2e_st);
update public.system_settings set updated_by = null where updated_by in (select id from e2e_users);
delete from public.profiles where id in (select id from e2e_users);
delete from auth.users where id in (select id from e2e_users);

alter table public.measurements enable trigger measurements_no_delete;
alter table public.observations enable trigger observations_no_delete;
alter table public.stations enable trigger stations_no_delete;
alter table public.system_settings enable trigger system_settings_audit;
commit;
