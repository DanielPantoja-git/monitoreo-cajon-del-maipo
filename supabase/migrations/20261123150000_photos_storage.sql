-- =============================================================================
-- 09 · Fase 4 — Almacenamiento de fotografías (PROMPT §10)
-- Bucket PRIVADO para originales. El cliente ya re-codifica la imagen (sin
-- EXIF/GPS) y verifica el resultado antes de subirla; la versión pública solo
-- se generará al moderar (Fase 8), con una nueva verificación en el servidor.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-original', 'photos-original', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Cada persona sube SOLO a su carpeta: <uid>/...  y solo con cuenta activa.
create policy photos_original_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos-original'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_active_user())
  );

-- Lectura: la propia persona o la administración. Sin UPDATE ni DELETE (inmutable).
create policy photos_original_select_own_or_admin on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos-original'
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin()))
  );

-- Un registro solo puede referenciar fotos de la carpeta de su propio autor.
create or replace function private.enforce_photo_owner()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is not null and new.photo_path is not null
     and not starts_with(new.photo_path, auth.uid()::text || '/') then
    raise exception 'La fotografía no pertenece a su cuenta' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.enforce_photo_owner() from public;

create trigger measurements_photo_owner before insert on public.measurements
  for each row execute function private.enforce_photo_owner();
create trigger observations_photo_owner before insert on public.observations
  for each row execute function private.enforce_photo_owner();
