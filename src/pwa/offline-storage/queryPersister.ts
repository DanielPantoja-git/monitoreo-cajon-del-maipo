import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { getDB } from './db';

const KEY = 'react-query-cache';

/**
 * Guarda en IndexedDB los últimos datos descargados (estaciones asignadas,
 * datos públicos, parámetros) para verlos sin conexión.
 */
export const idbPersister: Persister = {
  persistClient: async (client: PersistedClient) => {
    try {
      await (await getDB()).put('kv', client, KEY);
    } catch {
      /* sin almacenamiento: se ignora */
    }
  },
  restoreClient: async () => {
    try {
      return (await (await getDB()).get('kv', KEY)) as PersistedClient | undefined;
    } catch {
      return undefined;
    }
  },
  removeClient: async () => {
    try {
      await (await getDB()).delete('kv', KEY);
    } catch {
      /* noop */
    }
  },
};

/** Consultas que se conservan offline. Las de "mis registros" no: son del servidor y cambian. */
export const PERSISTED_QUERY_ROOTS = new Set(['my-stations', 'public-dataset', 'system-settings']);
/** Consultas con datos de la persona: se borran del dispositivo al cerrar sesión. */
export const USER_QUERY_ROOTS = ['my-stations', 'my-measurements', 'my-observations', 'admin-users', 'admin-stations'];
