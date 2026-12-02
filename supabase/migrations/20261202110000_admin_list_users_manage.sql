-- =============================================================================
-- 14 · Fase 7 — La lista de cuentas incluye el permiso "gestiona dispositivos"
--      de cada asignación (para marcarlo desde Administración → Cuentas).
-- =============================================================================
create or replace function public.admin_list_users()
returns table (
  id uuid, email text, full_name text, role public.user_role, account_status public.account_status,
  created_at timestamptz, last_sign_in_at timestamptz, disabled_at timestamptz, stations jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo la administración puede listar cuentas' using errcode = '42501';
  end if;
  return query
    select p.id, u.email::text, p.full_name, p.role, p.account_status, p.created_at,
           u.last_sign_in_at, p.disabled_at,
           coalesce((
             select jsonb_agg(jsonb_build_object(
                      'assignment_id', a.id, 'station_id', s.id, 'station_code', s.station_code,
                      'sector', s.sector, 'assigned_at', a.assigned_at,
                      'can_manage_devices', a.can_manage_devices)
                    order by s.station_code)
             from public.station_assignments a
             join public.stations s on s.id = a.station_id
             where a.user_id = p.id and a.is_active
           ), '[]'::jsonb)
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.account_status, p.full_name nulls last, u.email;
end;
$$;
revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
