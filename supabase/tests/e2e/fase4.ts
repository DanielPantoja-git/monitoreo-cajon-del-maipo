import { supabase } from '@/services/supabase/client';
import { buildPrecipitationRow, type PrecipitationFormValues } from '@/services/measurements/precipitationForm';
import { buildTemperatureRow } from '@/services/measurements/temperatureForm';
import { buildObservationRow } from '@/services/observations/observationForm';
import { findOverlappingReadings, getLastPrecipitationEnd, listMyMeasurements, submitMeasurement } from '@/services/measurements/submitService';
import { submitObservation } from '@/services/observations/submitService';
import { uploadSanitizedPhoto } from '@/services/storage/photoService';
import { utcToChileInput } from '@/utils/datetime';

const STATION = process.env.E2E_STATION_ID ?? (() => { throw new Error("Defina E2E_STATION_ID (id de SIM-01)"); })();
const results: string[] = [];
const check = (name: string, ok: boolean, detail: unknown = '') =>
  results.push(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
const errOf = async (p: Promise<unknown>) => { try { await p; return 'OK'; } catch (e) { const x = e as { code?: string; message?: string }; return `${x.code ?? ''} ${x.message ?? ''}`; } };

const { data: auth, error } = await supabase!.auth.signInWithPassword({ email: 'e2e-f4@example.invalid', password: 'E2e-Prueba-2026' });
if (error) throw error;
const uid = auth.user.id;
const now = new Date();
const day = (d: number) => utcToChileInput(new Date(now.getTime() - d * 86_400_000));
const base = (d: number): PrecipitationFormValues => ({
  stationId: STATION, periodStart: day(d + 1), periodEnd: day(d), readingAt: day(d), status: 'quantified', value: '',
  confirmedChecked: true, precipitationForm: 'rain', snowMelted: false, snowMeltMethod: '', estimatedMin: '', notes: '',
});
const send = (v: PrecipitationFormValues, ext = crypto.randomUUID(), photoPath: string | null = null) =>
  submitMeasurement(buildPrecipitationRow(v, { externalId: ext, now: new Date(), photoPath }));
const read = async (id: string) => (await supabase!.from('measurements').select('value, measurement_status, estimated_min_value, validation_status, observer_id, source').eq('id', id).single()).data!;

check('Continuidad: sin lecturas comunitarias previas', (await getLastPrecipitationEnd(STATION)) === null);

const ext1 = crypto.randomUUID();
const r1 = await send({ ...base(6), value: '12,5' }, ext1);
const m1 = await read(r1.id);
check('"12,5" se guarda como 12.5 con autor = sesión y origen comunidad', m1.value === 12.5 && m1.observer_id === uid && m1.source === 'community', m1);
check('Nueva medición queda pendiente de revisión', m1.validation_status === 'pending_review', m1);

const again = await send({ ...base(6), value: '12,5' }, ext1);
const { count } = await supabase!.from('measurements').select('id', { count: 'exact', head: true }).eq('external_id', ext1);
check('Reintento con mismo identificador: no duplica y lo reconoce', again.alreadySaved && again.id === r1.id && count === 1, { again, count });

const last = await getLastPrecipitationEnd(STATION);
check('Continuidad: el siguiente período empieza donde terminó el anterior', last !== null && Math.abs(new Date(last).getTime() - new Date(buildPrecipitationRow(base(6), { externalId: 'x', now }).period_end!).getTime()) < 1000, last);

const zero = await read((await send({ ...base(5), status: 'zero', value: '9' })).id);
check('0 mm se guarda como 0 exacto', zero.value === 0 && zero.measurement_status === 'zero', zero);
const trace = await read((await send({ ...base(4), status: 'trace', value: '0' })).id);
check('Traza se guarda SIN número (no 0)', trace.value === null && trace.measurement_status === 'trace', trace);
const ovf = await read((await send({ ...base(3), status: 'overflow', value: '120', estimatedMin: '120' })).id);
check('Rebalse: sin valor exacto, con límite inferior 120', ovf.value === null && ovf.estimated_min_value === 120, ovf);
const snow = await read((await send({ ...base(2), status: 'snow', value: '15' })).id);
check('Nieve sin fusión: no inventa milímetros', snow.value === null, snow);
const nm = await read((await send({ ...base(1), status: 'not_measured', value: '0' })).id);
check('No medido: no se convierte en 0', nm.value === null && nm.measurement_status === 'not_measured', nm);

const ovStart = buildPrecipitationRow(base(2), { externalId: 'x', now });
const overlaps = await findOverlappingReadings(STATION, ovStart.period_start!, ovStart.period_end!);
check('Aviso previo detecta superposición', overlaps.length >= 1, overlaps.length);
const dup = await send({ ...base(2), value: '3' });
check('Lectura superpuesta se guarda marcada para revisión con motivo', dup.validationStatus === 'flagged' && /superpuesto/.test(dup.systemNote ?? ''), dup);

const t = await submitMeasurement(buildTemperatureRow({ stationId: STATION, measuredAt: day(0.01), value: '-2,5', instrumentType: 'digital', sensorCondition: 'sol', notes: '' }, { externalId: crypto.randomUUID(), now: new Date() }));
const tm = (await supabase!.from('measurements').select('value, sensor_conditions').eq('id', t.id).single()).data!;
check('Temperatura "-2,5" y condición del sensor registradas', tm.value === -2.5 && tm.sensor_conditions === 'Expuesto al sol directo', tm);

// Fotos
const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9])], { type: 'image/jpeg' });
const photoId = crypto.randomUUID();
const path = await uploadSanitizedPhoto(jpeg, uid, photoId);
check('Foto sube a la carpeta propia del bucket privado', path.startsWith(`${uid}/`), path);
const path2 = await uploadSanitizedPhoto(jpeg, uid, photoId);
check('Re-subir la misma foto (reintento) no falla ni duplica', path2 === path);
const foreign = await errOf(supabase!.storage.from('photos-original').upload(`00000000-0000-4000-8000-000000000000/x/${crypto.randomUUID()}.jpg`, jpeg, { contentType: 'image/jpeg' }).then((r) => { if (r.error) throw r.error; }));
check('NO puede subir fotos a la carpeta de otra persona', foreign !== 'OK', foreign);
const png = await errOf(supabase!.storage.from('photos-original').upload(`${uid}/x/${crypto.randomUUID()}.png`, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' }).then((r) => { if (r.error) throw r.error; }));
check('El bucket solo acepta JPEG (las fotos saneadas)', png !== 'OK', png);
const { data: pub } = supabase!.storage.from('photos-original').getPublicUrl(path);
const anonFetch = await fetch(pub.publicUrl);
check('La foto original NO es accesible públicamente', anonFetch.status >= 400, anonFetch.status);
const stolen = await errOf(send({ ...base(10), value: '1' }, crypto.randomUUID(), `00000000-0000-4000-8000-000000000000/x/y.jpg`));
check('Un registro NO puede referenciar la foto de otra persona', stolen.startsWith('42501'), stolen);
const withPhoto = await send({ ...base(10), value: '1' }, crypto.randomUUID(), path);
check('Medición con foto propia se guarda', Boolean(withPhoto.id));

const obs = await submitObservation(buildObservationRow({ category: 'road_damage', description: 'Socavón en el borde del camino (PRUEBA E2E)', observedAt: day(0.02), stationId: '', sector: 'Las Vertientes', locationNote: '' }, { externalId: crypto.randomUUID(), now: new Date(), photoPath: path }));
check('Observación queda PENDIENTE DE REVISIÓN', obs.moderation_status === 'pending_review', obs);
const anonObs = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/observations?select=id&id=eq.${obs.id}`, { headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY } }).then((r) => r.json());
check('La observación pendiente NO es visible para visitantes', Array.isArray(anonObs) && anonObs.length === 0, anonObs);

const mine = await listMyMeasurements(uid);
check('"Mis registros" lista lo enviado', mine.length === 9, mine.length);

console.log(results.join('\n'));
console.log(`Total ${results.length} · Fallidas ${results.filter((r) => r.startsWith('FAIL')).length}`);
await supabase!.auth.signOut();
