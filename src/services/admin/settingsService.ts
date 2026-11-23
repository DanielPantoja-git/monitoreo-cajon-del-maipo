import { requireSupabase } from '@/services/supabase/requireClient';

export async function listSettings() {
  const { data, error } = await requireSupabase().from('system_settings').select('key, value, description, updated_at').order('key');
  if (error) throw error;
  return data;
}

export async function updateSetting(key: string, value: number) {
  const { error } = await requireSupabase().from('system_settings').update({ value }).eq('key', key);
  if (error) throw error;
}

export async function purgeSimulatedData() {
  const { data, error } = await requireSupabase().rpc('admin_purge_simulated_data');
  if (error) throw error;
  return data as Record<string, number>;
}
