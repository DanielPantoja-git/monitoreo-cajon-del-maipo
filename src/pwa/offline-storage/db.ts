import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { QueueItem } from './queue';

/**
 * Base local del dispositivo (PROMPT §8). IndexedDB sobrevive al cierre del
 * navegador y admite Blobs (fotos saneadas pendientes de subir).
 */
interface OfflineDB extends DBSchema {
  queue: {
    key: string;
    value: QueueItem;
    indexes: { by_owner: string };
  };
  kv: {
    key: string;
    value: unknown;
  };
}

export const DB_NAME = 'sjm-offline';
let dbPromise: Promise<IDBPDatabase<OfflineDB>> | null = null;

export function getDB() {
  dbPromise ??= openDB<OfflineDB>(DB_NAME, 1, {
    upgrade(db) {
      const q = db.createObjectStore('queue', { keyPath: 'id' });
      q.createIndex('by_owner', 'ownerId');
      db.createObjectStore('kv');
    },
  });
  return dbPromise;
}

/** Solo para pruebas: cierra y olvida la conexión. */
export async function __resetDBForTests() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}
