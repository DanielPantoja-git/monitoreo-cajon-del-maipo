// =============================================================================
// E2E Fase 6: cola offline REAL contra Supabase, con cortes de red simulados.
// Requiere: observador e2e-f4@example.invalid (asignado a SIM-01) y admin
// e2e-admin@example.invalid (ver fase6_setup.sql). Limpieza: fase6_cleanup.sql.
//   E2E_STATION_ID=<id SIM-01> npx vite-node supabase/tests/e2e/fase6_offline.ts
// =============================================================================
import 'fake-indexeddb/auto';

// "Interruptor de red": debe instalarse ANTES de crear el cliente de Supabase.
const realFetch = globalThis.fetch;
let offline = false;
globalThis.fetch = ((...a: Parameters<typeof fetch>) =>
  offline ? Promise.reject(new TypeError('fetch failed')) : realFetch(...a)) as typeof fetch;

const { createClient } = await import('@supabase/supabase-js');
const { supabase } = await import('@/services/supabase/client');
const { saveRecord } = await import('@/services/offline/saveRecord');
const { runSync } = await import('@/pwa/synchronization/runner');
const { getItem, listByOwner, updateItem } = await import('@/pwa/offline-storage/queue');
const { __resetDBForTests } = await import('@/pwa/offline-storage/db');
const { buildPrecipitationRow } = await import('@/services/measurements/precipitationForm');
const { buildObservationRow } = await import('@/services/observations/observationForm');
const { submitMeasurement } = await import('@/services/measurements/submitService');
const { utcToChileInput } = await import('@/utils/datetime');

const STATION = process.env.E2E_STATION_ID;
if (!STATION) throw new Error('Defina E2E_STATION_ID (id de SIM-01)');
const R: string[] = [];
const ck = (n: string, ok: boolean, d: unknown = '') => R.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' → ' + JSON.stringify(d)}`);
const measCount = async (ext: string) =>
  (await supabase!.from('measurements').select('id', { count: 'exact', head: true }).eq('external_id', ext)).count;
const obsCount = async (ext: string) =>
  (await supabase!.from('observations').select('id', { count: 'exact', head: true }).eq('external_id', ext)).count;

const login = async () =>
  (await supabase!.auth.signInWithPassword({ email: 'e2e-f4@example.invalid', password: 'E2e-Prueba-2026' })).data.user!.id;
const uid = await login();
const now = Date.now();
const day = (d: number) => utcToChileInput(new Date(now - d * 86_400_000));
const precip = (d: number, value: string, id: string) =>
  buildPrecipitationRow(
    { stationId: STATION, periodStart: day(d + 1), periodEnd: day(d), readingAt: day(d), status: 'quantified', value, confirmedChecked: false, precipitationForm: 'rain', snowMelted: false, snowMeltMethod: '', estimatedMin: '', notes: '' },
    { externalId: id, now: new Date() },
  );

// 1) Sin señal: se guarda en el teléfono
offline = true;
const id1 = crypto.randomUUID();
const it1 = await saveRecord({ id: id1, kind: 'measurement', ownerId: uid, stationId: STATION, row: precip(6, '4,5', id1), photo: null, summary: 'lluvia 1' });
const id2 = crypto.randomUUID();
const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' });
const it2 = await saveRecord({
  id: id2, kind: 'observation', ownerId: uid, stationId: null,
  row: buildObservationRow({ category: 'road_damage', description: 'Prueba offline E2E con foto', observedAt: day(0.05), stationId: '', sector: 'Las Vertientes', locationNote: '' }, { externalId: id2, now: new Date() }),
  photo: jpeg, summary: 'obs con foto',
});
ck('Sin señal: la medición queda guardada en el teléfono como pendiente', it1.status === 'pending' && it1.attempts >= 1, it1);
ck('Sin señal: la observación con foto queda pendiente con la foto guardada', it2.status === 'pending' && it2.photo instanceof Blob, it2.status);

// 2) "Se cierra el navegador"
await __resetDBForTests();
ck('Los registros sobreviven al cierre (reapertura de la base local)', (await listByOwner(uid)).length === 2);

// 3) Reintento sin señal
const rOff = await runSync(uid, { force: true });
ck('Reintento sin señal: no se pierde nada', rOff?.stoppedBy === 'network' && (await getItem(id1))?.status === 'pending', rOff);

// 4) Vuelve la señal
offline = false;
const rOn = await runSync(uid, { force: true });
ck('Al volver la señal se sincronizan los 2', rOn?.synced === 2, rOn);
ck('Medición en el servidor exactamente 1 vez', (await measCount(id1)) === 1);
ck('Observación en el servidor exactamente 1 vez y con foto subida', (await obsCount(id2)) === 1 && Boolean((await getItem(id2))?.photoPath));
ck('Tras confirmar, la foto se libera del teléfono', (await getItem(id2))?.photo === null);

// 5) Respuesta perdida: el servidor guardó, pero el teléfono no se enteró
const id3 = crypto.randomUUID();
offline = true;
await saveRecord({ id: id3, kind: 'measurement', ownerId: uid, stationId: STATION, row: precip(5, '2', id3), photo: null, summary: 'lluvia 3' });
offline = false;
await submitMeasurement(precip(5, '2', id3)); // llegó al servidor…
await updateItem(id3, { status: 'pending' }); // …pero el teléfono cree que sigue pendiente
const rLost = await runSync(uid, { force: true });
ck('Respuesta perdida + reintento: se reconoce y NO se duplica', rLost?.synced === 1 && (await measCount(id3)) === 1, { rLost, n: await measCount(id3) });

// 6) Sesión vencida con pendientes
const id4 = crypto.randomUUID();
offline = true;
await saveRecord({ id: id4, kind: 'measurement', ownerId: uid, stationId: STATION, row: precip(4, '1', id4), photo: null, summary: 'lluvia 4' });
offline = false;
await supabase!.auth.signOut({ scope: 'local' });
const rNoSession = await runSync(uid, { force: true });
ck('Sin sesión: no envía y conserva el registro', rNoSession?.stoppedBy === 'auth' && (await getItem(id4))?.status === 'pending', rNoSession);
await login();
const rRelog = await runSync(uid, { force: true });
ck('Al volver a ingresar con la MISMA cuenta, se envía', rRelog?.synced === 1 && (await measCount(id4)) === 1, rRelog);

// 7) Cuenta desactivada mientras había pendientes
const id5 = crypto.randomUUID();
offline = true;
await saveRecord({ id: id5, kind: 'measurement', ownerId: uid, stationId: STATION, row: precip(3, '3', id5), photo: null, summary: 'lluvia 5' });
offline = false;
const admin = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
await admin.auth.signInWithPassword({ email: 'e2e-admin@example.invalid', password: 'E2e-Prueba-2026' });
const dis = await admin.rpc('admin_set_account_status', { p_user_id: uid, p_status: 'disabled', p_reason: 'Prueba E2E offline' });
ck('Admin desactiva la cuenta', !dis.error, dis.error);
const rDis = await runSync(uid, { force: true });
const st5 = await getItem(id5);
ck(
  'Cuenta desactivada: no se acepta en el servidor y el registro se CONSERVA en el teléfono',
  st5 !== undefined && st5.status !== 'synced' && (await measCount(id5)) === 0,
  { rDis, status: st5?.status, err: st5?.lastError },
);
await admin.rpc('admin_set_account_status', { p_user_id: uid, p_status: 'active', p_reason: 'Fin prueba E2E' });

console.log(R.join('\n'));
console.log(`Total ${R.length} · Fallidas ${R.filter((r) => r.startsWith('FAIL')).length}`);
