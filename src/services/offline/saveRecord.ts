import type { TablesInsert } from '@/types/database.types';
import { enqueue, getItem, type QueueItem, type QueueKind } from '@/pwa/offline-storage/queue';
import { rememberOwner, requestPersistentStorage, runSync } from '@/pwa/synchronization/runner';

/**
 * Todo registro se guarda PRIMERO en el teléfono (IndexedDB) y luego se envía.
 * Con señal, se envía de inmediato; sin señal, queda pendiente y se envía solo
 * al recuperar la conexión (PROMPT §8.2). Nunca se pierde por falta de red.
 */
export async function saveRecord(input: {
  id: string;
  kind: QueueKind;
  ownerId: string;
  stationId: string | null;
  row: TablesInsert<'measurements'> | TablesInsert<'observations'>;
  photo: Blob | null;
  summary: string;
}): Promise<QueueItem> {
  rememberOwner(input.ownerId);
  void requestPersistentStorage();
  const existing = await getItem(input.id);
  if (!existing) await enqueue(input); // reintento del mismo formulario: no se duplica
  try {
    await runSync(input.ownerId, { force: true });
  } catch {
    /* queda pendiente: el motor reintentará */
  }
  return (await getItem(input.id))!;
}
