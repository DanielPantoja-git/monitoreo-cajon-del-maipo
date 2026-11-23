import type { TablesInsert } from '@/types/database.types';
import { listByOwner, recoverInterrupted, updateItem, type QueueItem } from '@/pwa/offline-storage/queue';
import { classifySyncError, retryDelayMs } from './classify';

export interface SyncDeps {
  /** uid de la sesión ACTUAL (null si no hay sesión válida). */
  currentUserId: () => Promise<string | null>;
  uploadPhoto: (blob: Blob, ownerId: string, recordId: string) => Promise<string>;
  submitMeasurement: (row: TablesInsert<'measurements'>) => Promise<{ id: string; validationStatus?: string; systemNote?: string | null }>;
  submitObservation: (row: TablesInsert<'observations'>) => Promise<{ id: string }>;
}

export interface SyncReport {
  synced: number;
  pending: number;
  needsReview: number;
  errors: number;
  stoppedBy: 'network' | 'auth' | 'owner_mismatch' | null;
}

/** Límite de tiempo por operación de red: con señal débil una petición puede quedar colgada. */
export const SYNC_OP_TIMEOUT_MS = 30_000;
export class SyncTimeoutError extends Error {
  constructor(step: string) {
    super(`Tiempo de espera agotado (${step}): la conexión es muy lenta o se interrumpió`);
    this.name = 'SyncTimeoutError';
  }
}
function withTimeout<T>(p: Promise<T>, step: string, ms = SYNC_OP_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new SyncTimeoutError(step)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}
/**
 * Exclusión mutua dentro de la pestaña (dos disparos simultáneos no envían
 * dos veces). Entre pestañas no se necesita un bloqueo adicional: el servidor
 * es idempotente (external_id único → "ya existe" = sincronizado) y la subida
 * de fotos usa una ruta fija por registro.
 */
let localChain: Promise<unknown> = Promise.resolve();
async function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = localChain.then(fn, fn);
  localChain = run.catch(() => undefined);
  return run;
}

const ready = (it: QueueItem, now: number) =>
  it.status === 'pending' ||
  (it.status === 'error' && (!it.lastAttemptAt || now - new Date(it.lastAttemptAt).getTime() >= retryDelayMs(it.attempts)));

/**
 * Sincroniza la cola de `ownerId`. Solo procede si la sesión actual es de ese
 * mismo usuario: una cola nunca se envía bajo otra cuenta (PROMPT §8.3).
 */
export async function syncOwnerQueue(
  ownerId: string,
  deps: SyncDeps,
  opts: { force?: boolean; timeoutMs?: number } = {},
): Promise<SyncReport> {
  const ms = opts.timeoutMs ?? SYNC_OP_TIMEOUT_MS;
  return withLock(async () => {
    const report: SyncReport = { synced: 0, pending: 0, needsReview: 0, errors: 0, stoppedBy: null };
    await recoverInterrupted(ownerId);
    const now = Date.now();
    const items = (await listByOwner(ownerId)).filter((i) => (opts.force ? i.status === 'pending' || i.status === 'error' : ready(i, now)));

    for (const item of items) {
      const uid = await withTimeout(deps.currentUserId(), 'verificar sesión', ms).catch(() => null);
      if (!uid) {
        report.stoppedBy = 'auth';
        break;
      }
      if (uid !== ownerId) {
        report.stoppedBy = 'owner_mismatch';
        break;
      }

      await updateItem(item.id, { status: 'syncing', lastAttemptAt: new Date().toISOString() });
      try {
        let photoPath = item.photoPath;
        if (item.photo && !photoPath) {
          photoPath = await withTimeout(deps.uploadPhoto(item.photo, ownerId, item.id), 'subir foto', ms);
          await updateItem(item.id, { photoPath });
        }
        const row = { ...item.row, photo_path: photoPath ?? null };
        const res = await withTimeout(
          item.kind === 'measurement'
            ? deps.submitMeasurement(row as TablesInsert<'measurements'>)
            : deps.submitObservation(row as TablesInsert<'observations'>),
          'enviar registro',
          ms,
        );
        const note = 'systemNote' in res && typeof res.systemNote === 'string' ? res.systemNote : null;
        // Confirmado por el servidor: se libera la foto local, el registro queda como comprobante.
        await updateItem(item.id, {
          status: 'synced',
          syncedAt: new Date().toISOString(),
          serverId: res.id,
          serverNote: note,
          photo: null,
          lastError: null,
        });
        report.synced++;
      } catch (e) {
        const kind = classifySyncError(e);
        const message = (e as { message?: string })?.message ?? 'Error desconocido';
        if (kind === 'network') {
          await updateItem(item.id, { status: 'pending', attempts: item.attempts + 1, lastError: 'Sin conexión' });
          report.stoppedBy = 'network';
          break;
        }
        if (kind === 'auth') {
          await updateItem(item.id, { status: 'pending', lastError: 'Sesión expirada: ingrese nuevamente para enviar' });
          report.stoppedBy = 'auth';
          break;
        }
        if (kind === 'duplicate') {
          await updateItem(item.id, { status: 'synced', syncedAt: new Date().toISOString(), photo: null, lastError: null });
          report.synced++;
          continue;
        }
        if (kind === 'rejected') {
          await updateItem(item.id, { status: 'needs_review', attempts: item.attempts + 1, lastError: message });
          report.needsReview++;
          continue;
        }
        await updateItem(item.id, { status: 'error', attempts: item.attempts + 1, lastError: message });
        report.errors++;
      }
    }
    const after = await listByOwner(ownerId);
    report.pending = after.filter((i) => i.status === 'pending' || i.status === 'error').length;
    return report;
  });
}
