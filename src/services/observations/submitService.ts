import type { TablesInsert } from '@/types/database.types';
import { requireSupabase } from '@/services/supabase/requireClient';

export async function submitObservation(row: TablesInsert<'observations'>) {
  const sb = requireSupabase();
  const { data, error } = await sb.from('observations').insert(row).select('id, moderation_status').single();
  if (error?.code === '23505' && row.external_id) {
    const { data: existing } = await sb.from('observations').select('id, moderation_status').eq('external_id', row.external_id).maybeSingle();
    if (existing) return { ...existing, alreadySaved: true };
  }
  if (error) throw error;
  return { ...data, alreadySaved: false };
}

export async function listMyObservations(userId: string, limit = 10) {
  const { data, error } = await requireSupabase()
    .from('observations')
    .select('id, category, description, observed_at, received_at_server, sector, moderation_status, moderation_note, photo_path')
    .eq('observer_id', userId)
    .order('received_at_server', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}
