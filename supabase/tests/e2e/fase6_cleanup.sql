-- Limpieza de las cuentas E2E de la Fase 6 (todo en una transacción; las
-- protecciones contra borrado se desactivan SOLO dentro de ella).
begin;
set local storage.allow_delete_query = 'true';
alter table public.measurements disable trigger measurements_no_delete;
alter table public.observations disable trigger observations_no_delete;
delete from storage.objects where bucket_id = 'photos-original'
  and (name like 'e2e00000-0000-4000-8000-0000000000c3/%' or name like 'e2e00000-0000-4000-8000-0000000000a1/%');
delete from public.audit_logs where entity_id in (
  select id::text from public.measurements where observer_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1')
  union all select id::text from public.observations where observer_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1'));
delete from public.measurements where observer_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
delete from public.observations where observer_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
delete from public.audit_logs
 where actor_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1')
    or entity_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1')
    or metadata->>'user_id' in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
delete from public.station_assignments where user_id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
delete from public.profiles where id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
delete from auth.users where id in ('e2e00000-0000-4000-8000-0000000000c3','e2e00000-0000-4000-8000-0000000000a1');
alter table public.measurements enable trigger measurements_no_delete;
alter table public.observations enable trigger observations_no_delete;
commit;
