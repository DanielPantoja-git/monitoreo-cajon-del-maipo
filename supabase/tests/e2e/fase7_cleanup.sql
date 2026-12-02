-- Limpieza de la prueba E2E de la Fase 7: cuentas e2e, dispositivos E2E-*,
-- sus mediciones, eventos y bitácora. Protecciones desactivadas SOLO aquí.
begin;
alter table public.measurements disable trigger measurements_no_delete;
alter table public.devices disable trigger devices_no_delete;
alter table public.station_assignments disable trigger assignments_no_delete;

create temp table e2e_users on commit drop as
  select unnest(array['e2e00000-0000-4000-8000-0000000000a1', 'e2e00000-0000-4000-8000-0000000000b7']::uuid[]) as id;
create temp table e2e_dev on commit drop as
  select id from public.devices where device_code like 'E2E-%';
create temp table e2e_meas on commit drop as
  select id from public.measurements where device_id in (select id from e2e_dev);
create temp table e2e_asg on commit drop as
  select id from public.station_assignments where user_id in (select id from e2e_users);

delete from public.audit_logs
 where actor_id in (select id from e2e_users)
    or entity_id in (select id::text from e2e_users)
    or entity_id in (select id::text from e2e_dev)
    or entity_id in (select id::text from e2e_meas)
    or entity_id in (select id::text from e2e_asg)
    or metadata->>'user_id' in (select id::text from e2e_users);
delete from public.measurement_revisions where measurement_id in (select id from e2e_meas);
delete from public.measurements where id in (select id from e2e_meas);
delete from public.device_events where device_id in (select id from e2e_dev);
delete from public.devices where id in (select id from e2e_dev);
delete from public.station_assignments where user_id in (select id from e2e_users);
delete from public.profiles where id in (select id from e2e_users);
delete from auth.users where id in (select id from e2e_users);

alter table public.measurements enable trigger measurements_no_delete;
alter table public.devices enable trigger devices_no_delete;
alter table public.station_assignments enable trigger assignments_no_delete;
commit;
select (select count(*) from public.devices where device_code like 'E2E-%') dispositivos_e2e,
       (select count(*) from auth.users where email like 'e2e-%') cuentas_e2e,
       (select count(*) from pg_trigger where tgname like '%no_delete' and tgenabled = 'O') protecciones_activas;
