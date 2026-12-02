import { FunctionsHttpError } from '@supabase/supabase-js';
import { requireSupabase } from '@/services/supabase/requireClient';
import type { Enums } from '@/types/database.types';

export interface AdminUserStation {
  assignment_id: string;
  station_id: string;
  station_code: string;
  sector: string;
  assigned_at: string;
  can_manage_devices?: boolean;
}

export async function listUsers() {
  const { data, error } = await requireSupabase().rpc('admin_list_users');
  if (error) throw error;
  return (data ?? []).map((u) => ({ ...u, stations: (u.stations ?? []) as unknown as AdminUserStation[] }));
}
export type AdminUser = Awaited<ReturnType<typeof listUsers>>[number];

export interface InviteResult {
  user_id: string;
  warning?: string;
}

export async function inviteObserver(input: { email: string; full_name?: string; station_ids: string[] }) {
  const { data, error } = await requireSupabase().functions.invoke<InviteResult>('invite-observer', {
    body: { ...input, full_name: input.full_name || undefined, redirect_to: `${window.location.origin}/nueva-contrasena` },
  });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? 'No fue posible enviar la invitación');
    }
    throw new Error('Sin conexión con el servidor. Intente nuevamente.');
  }
  return data!;
}

export async function setAccountStatus(userId: string, status: Exclude<Enums<'account_status'>, 'invited'>, reason: string) {
  const { error } = await requireSupabase().rpc('admin_set_account_status', {
    p_user_id: userId,
    p_status: status,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function revokeSessions(userId: string, reason: string) {
  const { error } = await requireSupabase().rpc('admin_revoke_sessions', { p_user_id: userId, p_reason: reason });
  if (error) throw error;
}

export async function assignStation(userId: string, stationId: string) {
  const { error } = await requireSupabase()
    .from('station_assignments')
    .insert({ user_id: userId, station_id: stationId });
  if (error) throw error;
}

export async function endAssignment(assignmentId: string, reason: string) {
  const { error } = await requireSupabase()
    .from('station_assignments')
    .update({ is_active: false, notes: reason })
    .eq('id', assignmentId);
  if (error) throw error;
}

/** Mensaje legible para errores de PostgREST/RPC. */
export function adminErrorMessage(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === '23505') return 'Esa asignación ya existe.';
  if (err?.code === '42501') return err.message?.startsWith('permission denied') ? 'No tiene permisos para esta acción.' : (err.message ?? 'No autorizado.');
  if (err?.code === '23514' && err.message) return err.message;
  if (e instanceof Error && e.message) return e.message;
  return 'No fue posible completar la acción.';
}
