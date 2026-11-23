import { FunctionsHttpError } from '@supabase/supabase-js';
import { requireSupabase } from '@/services/supabase/requireClient';
import type { Enums } from '@/types/database.types';

export async function listObservationsForModeration(statuses: Enums<'moderation_status'>[]) {
  const { data, error } = await requireSupabase()
    .from('observations')
    .select('id, category, description, observed_at, received_at_server, station_id, sector, location_note, observer_id, source, photo_path, public_photo_path, moderation_status, moderation_note, moderated_at')
    .in('moderation_status', statuses)
    .order('received_at_server', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data;
}
export type ModerationItem = Awaited<ReturnType<typeof listObservationsForModeration>>[number];

/** Enlace temporal (10 min) a la foto ORIGINAL privada, solo para la administración. */
export async function signedOriginalPhoto(path: string) {
  const { data, error } = await requireSupabase().storage.from('photos-original').createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

export function publicPhotoUrl(path: string) {
  return requireSupabase().storage.from('photos-public').getPublicUrl(path).data.publicUrl;
}

export async function moderateObservation(input: {
  observation_id: string;
  status: Enums<'moderation_status'>;
  reason: string;
  publish_photo: boolean;
}) {
  const { data, error } = await requireSupabase().functions.invoke<{ ok: boolean; note: string | null; public_photo_path: string | null }>(
    'moderate-observation',
    { body: input },
  );
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const payload = (await error.context.json().catch(() => null)) as { error?: string } | null;
      throw new Error(payload?.error ?? 'No fue posible moderar');
    }
    throw new Error('Sin conexión con el servidor.');
  }
  return data!;
}
