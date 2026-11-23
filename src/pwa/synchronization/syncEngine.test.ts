import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetDBForTests, DB_NAME } from '@/pwa/offline-storage/db';
import { countUnsynced, enqueue, getItem, listByOwner, ownersWithUnsynced, pruneSynced, updateItem } from '@/pwa/offline-storage/queue';
import { classifySyncError } from './classify';
import { syncOwnerQueue, type SyncDeps } from './syncEngine';

const A = 'user-a';
const B = 'user-b';
let seq = 0;
const add = (owner = A, extra: Partial<Parameters<typeof enqueue>[0]> = {}) =>
  enqueue({
    id: `rec-${++seq}`,
    kind: 'measurement',
    ownerId: owner,
    stationId: 'st',
    row: { variable_type: 'precipitation', unit: 'mm', measurement_status: 'zero', value: 0, measured_at: 'x', station_id: 'st', source: 'community', external_id: `rec-${seq}` },
    photo: null,
    summary: 'prueba',
    ...extra,
  });

function deps(over: Partial<SyncDeps> = {}): SyncDeps & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    currentUserId: async () => A,
    uploadPhoto: async (_b, owner, id) => `${owner}/2026-11/${id}.jpg`,
    submitMeasurement: async (row) => {
      calls.push(row.external_id!);
      return { id: `srv-${row.external_id}` };
    },
    submitObservation: async (row) => {
      calls.push(row.external_id!);
      return { id: `srv-${row.external_id}` };
    },
    ...over,
  };
}

beforeEach(async () => {
  await __resetDBForTests();
  indexedDB.deleteDatabase(DB_NAME);
});
afterEach(() => vi.useRealTimers());

describe('cola local (IndexedDB)', () => {
  it('guarda el registro como pendiente con su identificador único', async () => {
    const it1 = await add();
    expect((await getItem(it1.id))?.status).toBe('pending');
    expect(await countUnsynced(A)).toBe(1);
  });

  it('el mismo identificador no se encola dos veces', async () => {
    const it1 = await add();
    await expect(enqueue({ ...it1 })).rejects.toBeTruthy();
    expect((await listByOwner(A)).length).toBe(1);
  });

  it('los registros sobreviven a cerrar y reabrir la base (cierre del navegador)', async () => {
    await add();
    await __resetDBForTests();
    expect((await listByOwner(A)).length).toBe(1);
  });

  it('la limpieza NUNCA borra pendientes, errores ni registros en revisión', async () => {
    const p = await add();
    const e = await add();
    const r = await add();
    const s = await add();
    await updateItem(e.id, { status: 'error' });
    await updateItem(r.id, { status: 'needs_review' });
    await updateItem(s.id, { status: 'synced', syncedAt: '2020-01-01T00:00:00Z' });
    await pruneSynced(A, 7);
    const ids = (await listByOwner(A)).map((i) => i.id);
    expect(ids).toEqual([p.id, e.id, r.id]);
  });
});

describe('sincronización', () => {
  it('envía y marca como sincronizado solo tras confirmación del servidor', async () => {
    const it1 = await add();
    const r = await syncOwnerQueue(A, deps());
    const after = await getItem(it1.id);
    expect(r.synced).toBe(1);
    expect(after?.status).toBe('synced');
    expect(after?.serverId).toBe(`srv-${it1.id}`);
  });

  it('sin conexión: queda pendiente, cuenta el intento y no se pierde', async () => {
    const it1 = await add();
    const r = await syncOwnerQueue(A, deps({ submitMeasurement: async () => { throw new TypeError('Failed to fetch'); } }));
    const after = await getItem(it1.id);
    expect(r.stoppedBy).toBe('network');
    expect(after?.status).toBe('pending');
    expect(after?.attempts).toBe(1);
  });

  it('reintento tras corte: el servidor responde "ya existe" (23505) → sincronizado, sin duplicar', async () => {
    const it1 = await add();
    const r = await syncOwnerQueue(A, deps({ submitMeasurement: async () => { throw { code: '23505', message: 'duplicate key' }; } }));
    expect(r.synced).toBe(1);
    expect((await getItem(it1.id))?.status).toBe('synced');
  });

  it('dos sincronizaciones simultáneas no envían dos veces el mismo registro', async () => {
    await add();
    await add();
    const d = deps({
      submitMeasurement: async (row) => {
        await new Promise((res) => setTimeout(res, 20));
        d.calls.push(row.external_id!);
        return { id: 'x' };
      },
    });
    await Promise.all([syncOwnerQueue(A, d), syncOwnerQueue(A, d), syncOwnerQueue(A, d)]);
    expect(d.calls.sort()).toEqual([...new Set(d.calls)].sort());
    expect(d.calls.length).toBe(2);
  });

  it('sesión vencida: no se borra nada, queda pendiente y se detiene', async () => {
    const it1 = await add();
    const r = await syncOwnerQueue(A, deps({ submitMeasurement: async () => { throw { code: 'PGRST301', message: 'JWT expired' }; } }));
    expect(r.stoppedBy).toBe('auth');
    expect((await getItem(it1.id))?.status).toBe('pending');
  });

  it('sin sesión: no intenta enviar', async () => {
    await add();
    const d = deps({ currentUserId: async () => null });
    const r = await syncOwnerQueue(A, d);
    expect(r.stoppedBy).toBe('auth');
    expect(d.calls).toEqual([]);
  });

  it('la cola de un usuario NO se sincroniza bajo otra cuenta', async () => {
    await add(A);
    const d = deps({ currentUserId: async () => B });
    const r = await syncOwnerQueue(A, d);
    expect(r.stoppedBy).toBe('owner_mismatch');
    expect(d.calls).toEqual([]);
    expect(await ownersWithUnsynced()).toEqual([A]);
  });

  it('cuenta desactivada o estación retirada (42501): se conserva para revisión, no se borra', async () => {
    const it1 = await add();
    await syncOwnerQueue(A, deps({ submitMeasurement: async () => { throw { code: '42501', message: 'Su cuenta no está habilitada para registrar mediciones' }; } }));
    const after = await getItem(it1.id);
    expect(after?.status).toBe('needs_review');
    expect(after?.lastError).toMatch(/no está habilitada/);
  });

  it('un rechazo no bloquea el envío de los demás registros', async () => {
    const bad = await add();
    const good = await add();
    await syncOwnerQueue(A, deps({
      submitMeasurement: async (row) => {
        if (row.external_id === bad.id) throw { code: '23514', message: 'fecha en el futuro' };
        return { id: 'ok' };
      },
    }));
    expect((await getItem(bad.id))?.status).toBe('needs_review');
    expect((await getItem(good.id))?.status).toBe('synced');
  });

  it('sube la foto primero, una sola vez, y la libera del teléfono al confirmar', async () => {
    const it1 = await add(A, { photo: new Blob(['jpeg'], { type: 'image/jpeg' }) });
    let uploads = 0;
    let firstTry = true;
    const d = deps({
      uploadPhoto: async (_b, owner, id) => { uploads++; return `${owner}/m/${id}.jpg`; },
      submitMeasurement: async (row) => {
        if (firstTry) { firstTry = false; throw new TypeError('Failed to fetch'); }
        expect(row.photo_path).toBe(`${A}/m/${it1.id}.jpg`);
        return { id: 'ok' };
      },
    });
    await syncOwnerQueue(A, d); // se corta la red tras subir la foto
    await syncOwnerQueue(A, d); // reintento: no vuelve a subirla
    const after = await getItem(it1.id);
    expect(uploads).toBe(1);
    expect(after?.status).toBe('synced');
    expect(after?.photo).toBeNull();
  });

  it('errores transitorios se reintentan con espera creciente', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-23T12:00:00Z'));
    const it1 = await add();
    const d = deps({ submitMeasurement: async () => { throw { message: 'Internal Server Error', status: 500 }; } });
    await syncOwnerQueue(A, d);
    expect((await getItem(it1.id))?.status).toBe('error');
    const okDeps = deps();
    await syncOwnerQueue(A, okDeps); // inmediatamente: aún en espera
    expect(okDeps.calls).toEqual([]);
    vi.setSystemTime(new Date('2026-11-23T12:01:00Z'));
    await syncOwnerQueue(A, okDeps);
    expect((await getItem(it1.id))?.status).toBe('synced');
  });

  it('un cierre a mitad de envío ("sincronizando") se recupera como pendiente', async () => {
    const it1 = await add();
    await updateItem(it1.id, { status: 'syncing', lastAttemptAt: '2020-01-01T00:00:00Z' });
    await syncOwnerQueue(A, deps());
    expect((await getItem(it1.id))?.status).toBe('synced');
  });
});

describe('clasificación de errores', () => {
  it.each([
    [new TypeError('Failed to fetch'), 'network'],
    [{ name: 'AuthRetryableFetchError', message: 'x' }, 'network'],
    [{ code: '23505' }, 'duplicate'],
    [{ code: 'PGRST301', message: 'JWT expired' }, 'auth'],
    [{ code: '42501', message: 'La estación no está asignada a su cuenta' }, 'rejected'],
    [{ code: '23514', message: 'check' }, 'rejected'],
    [{ statusCode: '403', message: 'new row violates row-level security policy' }, 'rejected'],
    [{ status: 500, message: 'Internal' }, 'retryable'],
  ])('%j → %s', (err, kind) => {
    expect(classifySyncError(err)).toBe(kind);
  });
});

describe('peticiones colgadas', () => {
  it('una petición que no responde se corta por tiempo y el registro queda pendiente (no "sincronizando" para siempre)', async () => {
    const it1 = await add();
    const r = await syncOwnerQueue(A, deps({ submitMeasurement: () => new Promise(() => {}) }), { timeoutMs: 50 });
    expect(r.stoppedBy).toBe('network');
    const after = await getItem(it1.id);
    expect(after?.status).toBe('pending');
    expect(after?.lastError).toBe('Sin conexión');
  });
});

describe('comprobante local', () => {
  it('un registro recién sincronizado se conserva en el teléfono (comprobante de 7 días)', async () => {
    const it1 = await add();
    await syncOwnerQueue(A, deps());
    await pruneSynced(A, 7);
    expect((await getItem(it1.id))?.status).toBe('synced');
  });
});
