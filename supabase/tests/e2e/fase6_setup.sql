-- Cuentas temporales para supabase/tests/e2e/fase6_offline.ts (dominio .invalid: sin correos).
do $$
declare obs uuid := 'e2e00000-0000-4000-8000-0000000000c3'; adm uuid := 'e2e00000-0000-4000-8000-0000000000a1';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values
   ('00000000-0000-0000-0000-000000000000', obs, 'authenticated', 'authenticated', 'e2e-f4@example.invalid',
     extensions.crypt('E2e-Prueba-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"E2E Offline"}', now(), now(), '', '', '', ''),
   ('00000000-0000-0000-0000-000000000000', adm, 'authenticated', 'authenticated', 'e2e-admin@example.invalid',
     extensions.crypt('E2e-Prueba-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"E2E Admin"}', now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at) values
   (obs::text, obs, jsonb_build_object('sub', obs::text, 'email', 'e2e-f4@example.invalid', 'email_verified', true), 'email', now(), now()),
   (adm::text, adm, jsonb_build_object('sub', adm::text, 'email', 'e2e-admin@example.invalid', 'email_verified', true), 'email', now(), now());
  update public.profiles set account_status = 'active' where id in (obs, adm);
  update public.profiles set role = 'admin' where id = adm;
  insert into public.station_assignments (user_id, station_id) select obs, id from public.stations where station_code = 'SIM-01';
end $$;
select id as e2e_station_id from public.stations where station_code = 'SIM-01';
