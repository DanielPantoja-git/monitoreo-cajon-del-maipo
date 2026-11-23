import { submitMeasurement } from '@/services/measurements/submitService';
import { submitObservation } from '@/services/observations/submitService';
import { uploadSanitizedPhoto } from '@/services/storage/photoService';
import { supabase } from '@/services/supabase/client';
import type { SyncDeps } from './syncEngine';

/** Dependencias reales del motor de sincronización (Supabase). */
export const realSyncDeps: SyncDeps = {
  currentUserId: async () => {
    if (!supabase) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  },
  uploadPhoto: uploadSanitizedPhoto,
  submitMeasurement,
  submitObservation,
};
