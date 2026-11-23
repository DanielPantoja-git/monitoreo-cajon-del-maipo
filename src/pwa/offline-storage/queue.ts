import type { TablesInsert } from '@/types/database.types';
import { getDB } from './db';

/**
 * Cola local de registros (PROMPT §8.3). Cada elemento:
 *  - id = external_id del registro → idempotencia en el servidor.
 *  - ownerId: usuario con el que se creó. Solo se sincroniza con ESA sesión.
 *    El autor definitivo lo fija el servidor (auth.uid()); ownerId solo
 *    protege la cola del dispositivo.
 *  - No se elimina hasta que el servidor confirma la persistencia.
 */
export type QueueStatus = 'pending' | 'syncing' | 'synced' | 'error' | 'needs_review';
export type QueueKind = 'measurement' | 'observation';

export interface QueueItem {
  id: string;
  kind: QueueKind;
  ownerId: string;
  stationId: string | null;
  row: TablesInsert<'measurements'> | TablesInsert<'observations'>;
  photo: Blob | null;
  photoPath: string | null;
  summary: string;
  createdAtLocal: string;
  status: QueueStatus;
  attempts: number;
  lastError: string | null;
  lastAttemptAt: string | null;
  syncedAt: string | null;
  serverId: string | null;
  serverNote: string | null;
}

type Listener = () => void;
const listeners = new Set<Listener>();
export function subscribeQueue(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Un único canal para avisar a otras pestañas abiertas de la aplicación. */
let channel: BroadcastChannel | null = null;
function getChannel(): BroadcastChannel | null {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel('sjm-queue');
  channel.onmessage = () => listeners.forEach((fn) => fn());
  (channel as unknown as { unref?: () => void }).unref?.(); // Node (pruebas): no retener el proceso
  return channel;
}
function notify() {
  listeners.forEach((fn) => fn());
  getChannel()?.postMessage('changed');
}

export async function enqueue(
  input: Pick<QueueItem, 'id' | 'kind' | 'ownerId' | 'stationId' | 'row' | 'photo' | 'summary'>,
): Promise<QueueItem> {
  const item: QueueItem = {
    ...input,
    photoPath: null,
    createdAtLocal: new Date().toISOString(),
    status: 'pending',
    attempts: 0,
    lastError: null,
    lastAttemptAt: null,
    syncedAt: null,
    serverId: null,
    serverNote: null,
  };
  const db = await getDB();
  // add() falla si el id ya existe: un mismo registro no se encola dos veces.
  await db.add('queue', item);
  notify();
  return item;
}

export async function getItem(id: string) {
  return (await getDB()).get('queue', id);
}

export async function listByOwner(ownerId: string): Promise<QueueItem[]> {
  const items = await (await getDB()).getAllFromIndex('queue', 'by_owner', ownerId);
  return items.sort((a, b) => a.createdAtLocal.localeCompare(b.createdAtLocal));
}

export async function countUnsynced(ownerId: string): Promise<number> {
  return (await listByOwner(ownerId)).filter((i) => i.status !== 'synced').length;
}

/** Actualización transaccional (lee y escribe en la misma transacción). */
export async function updateItem(id: string, patch: Partial<QueueItem>): Promise<QueueItem | undefined> {
  const db = await getDB();
  const tx = db.transaction('queue', 'readwrite');
  const current = await tx.store.get(id);
  if (!current) {
    await tx.done;
    return undefined;
  }
  const next = { ...current, ...patch, id: current.id, ownerId: current.ownerId };
  await tx.store.put(next);
  await tx.done;
  notify();
  return next;
}

/**
 * Limpia SOLO elementos confirmados por el servidor y antiguos.
 * Pendientes, con error o en revisión nunca se eliminan automáticamente.
 */
export async function pruneSynced(ownerId: string, olderThanDays = 7) {
  const limit = Date.now() - olderThanDays * 86_400_000;
  const db = await getDB();
  for (const it of await listByOwner(ownerId)) {
    if (it.status === 'synced' && it.syncedAt && new Date(it.syncedAt).getTime() < limit) {
      await db.delete('queue', it.id);
    }
  }
  notify();
}

/** Recupera elementos que quedaron "sincronizando" si la app se cerró a mitad. */
export async function recoverInterrupted(ownerId: string, staleMs = 2 * 60_000) {
  const now = Date.now();
  for (const it of await listByOwner(ownerId)) {
    if (it.status === 'syncing' && (!it.lastAttemptAt || now - new Date(it.lastAttemptAt).getTime() > staleMs)) {
      await updateItem(it.id, { status: 'pending' });
    }
  }
}

/** Dueños con elementos sin sincronizar (para avisar si otra cuenta dejó pendientes). */
export async function ownersWithUnsynced(): Promise<string[]> {
  const all = await (await getDB()).getAll('queue');
  return [...new Set(all.filter((i) => i.status !== 'synced').map((i) => i.ownerId))];
}
