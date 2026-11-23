import { requireSupabase } from '@/services/supabase/requireClient';

export async function signIn(email: string, password: string) {
  const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

/** scope 'local' = este dispositivo; 'global' = todos los dispositivos. */
export async function signOut(scope: 'local' | 'global' = 'local') {
  const { error } = await requireSupabase().auth.signOut({ scope });
  if (error) throw error;
}

export async function requestPasswordReset(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/nueva-contrasena`,
  });
  // Por privacidad, solo se informan errores de red o de límite de envíos.
  if (error && (error.status === 429 || error.name === 'AuthRetryableFetchError')) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error) throw error;
}

export async function updateMyName(userId: string, fullName: string) {
  const { error } = await requireSupabase()
    .from('profiles')
    .update({ full_name: fullName })
    .eq('id', userId);
  if (error) throw error;
}
