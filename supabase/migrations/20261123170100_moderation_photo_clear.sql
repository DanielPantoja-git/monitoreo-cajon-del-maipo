-- =============================================================================
-- 12 · Moderación: permitir RETIRAR la foto pública al publicar sin foto.
-- p_public_photo_path = ''  → sin foto pública
-- p_public_photo_path = null → conservar la actual (compatibilidad)
-- =============================================================================
create or replace function public.admin_moderate_observation(
  p_observation_id uuid, p_status public.moderation_status, p_reason text,
  p_public_photo_path text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede moderar observaciones' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Debe indicar el motivo' using errcode = '23514';
  end if;

  perform set_config('app.change_reason', btrim(p_reason), true);
  update public.observations o set
    moderation_status = p_status,
    moderation_note   = btrim(p_reason),
    moderated_by      = auth.uid(),
    moderated_at      = now(),
    published_at      = case when p_status in ('published_unverified', 'verified') then coalesce(o.published_at, now()) else null end,
    public_photo_path = case
                          when p_status not in ('published_unverified', 'verified') then null
                          when p_public_photo_path = '' then null
                          else coalesce(p_public_photo_path, o.public_photo_path)
                        end
  where o.id = p_observation_id;
  if not found then
    raise exception 'Observación no encontrada' using errcode = 'P0002';
  end if;
  perform set_config('app.change_reason', '', true);
end;
$$;
revoke all on function public.admin_moderate_observation(uuid, public.moderation_status, text, text) from public, anon;
grant execute on function public.admin_moderate_observation(uuid, public.moderation_status, text, text) to authenticated;
