import { pruneSynced } from '@/pwa/offline-storage/queue';
import { realSyncDeps } from './realDeps';
import { syncOwnerQueue, type SyncReport } from './syncEngine';

const LAST_OWNER_KEY = 'sjm.queue.lastOwner';

export function rememberOwner(uid: string) {
  try {
    localStorage.setItem(LAST_OWNER_KEY, uid);
  } catch {
    /* noop */
  }
}
export function lastOwner(): string | null {
  try {
    return localStorage.getItem(LAST_OWNER_KEY);
  } catch {
    return null;
  }
}

type ReportListener = (r: SyncReport) => void;
const reportListeners = new Set<ReportListener>();
export function onSyncReport(fn: ReportListener) {
  reportListeners.add(fn);
  return () => reportListeners.delete(fn);
}

/** Sincroniza la cola del usuario indicado (solo si es la sesión actual). */
export async function runSync(uid: string, opts: { force?: boolean } = {}): Promise<SyncReport | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const report = await syncOwnerQueue(uid, realSyncDeps, opts);
  reportListeners.forEach((fn) => fn(report));
  await pruneSynced(uid, 7);
  return report;
}

/** Pide al navegador que no borre el almacenamiento local por falta de espacio. */
export async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* no soportado */
  }
}
