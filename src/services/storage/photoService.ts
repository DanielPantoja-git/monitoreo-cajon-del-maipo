import { requireSupabase } from '@/services/supabase/requireClient';
import { formatChile } from '@/utils/datetime';

export const PHOTO_BUCKET = 'photos-original';

/**
 * Sube una foto YA SANEADA al bucket privado, en la carpeta del usuario.
 * El nombre usa el identificador del registro: un reintento no duplica.
 */
export async function uploadSanitizedPhoto(blob: Blob, userId: string, recordId: string): Promise<string> {
  const path = `${userId}/${formatChile(new Date(), 'yyyy-MM')}/${recordId}.jpg`;
  const { error } = await requireSupabase()
    .storage.from(PHOTO_BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error && !/exists|duplicate/i.test(error.message)) throw error;
  return path;
}
