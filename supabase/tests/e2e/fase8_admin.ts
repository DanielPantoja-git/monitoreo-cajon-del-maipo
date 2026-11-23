// =============================================================================
// E2E Fase 8: administración contra Supabase real.
// Requiere fase6_setup.sql (observador e2e-f4 asignado a SIM-01 + admin e2e-admin).
// Limpieza: fase8_cleanup.sql.
//   E2E_STATION_ID=<id SIM-01> npx vite-node supabase/tests/e2e/fase8_admin.ts
// =============================================================================
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase/client';
import { moderateObservation, publicPhotoUrl } from '@/services/admin/moderationService';
import { createStation, listAllStations, updateStation } from '@/services/admin/stationsAdmin';
import { correctMeasurement, listRevisions, setValidation } from '@/services/admin/reviewService';
import { listAuditLogs } from '@/services/admin/auditService';
import { purgeSimulatedData, updateSetting } from '@/services/admin/settingsService';
import { fetchPublicDataset } from '@/services/measurements/repository';
import { submitMeasurement } from '@/services/measurements/submitService';
import { submitObservation } from '@/services/observations/submitService';
import { uploadSanitizedPhoto } from '@/services/storage/photoService';
import { buildPrecipitationRow } from '@/services/measurements/precipitationForm';
import { buildObservationRow } from '@/services/observations/observationForm';
import { utcToChileInput } from '@/utils/datetime';

process.on('unhandledRejection', (e) => { console.log('ERROR NO CONTROLADO:', JSON.stringify(e), (e as Error)?.stack ?? ''); process.exit(1); });
const STATION = process.env.E2E_STATION_ID;
if (!STATION) throw new Error('Defina E2E_STATION_ID');
const R: string[] = [];
const ck = (n: string, ok: boolean, d: unknown = '') => R.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' → ' + JSON.stringify(d)}`);
const err = async (p: Promise<unknown>) => { try { await p; return 'OK'; } catch (e) { return (e as { message?: string }).message ?? 'error'; } };
const login = (email: string) => supabase!.auth.signInWithPassword({ email, password: 'E2e-Prueba-2026' }).then((r) => r.data.user!.id);

const jfif = [0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
const exif = [0xff, 0xe1, 0, 16, ...[...'Exif\0\0MM\0*'].map((c) => c.charCodeAt(0)), 0, 0];
const cleanJpeg = new Blob([new Uint8Array([...jfif, 0xff, 0xd9])], { type: 'image/jpeg' });
const exifJpeg = new Blob([new Uint8Array([...jfif.slice(0, 2), ...exif, ...jfif.slice(2), 0xff, 0xd9])], { type: 'image/jpeg' });
const day = (d: number) => utcToChileInput(new Date(Date.now() - d * 86_400_000));

// ---------- Observador: 2 observaciones con foto (una con EXIF, como lo haría un cliente malicioso)
const obsUid = await login('e2e-f4@example.invalid');
const mkObs = async (desc: string, photo: Blob) => {
  const id = crypto.randomUUID();
  const path = await uploadSanitizedPhoto(photo, obsUid, id);
  return (await submitObservation(buildObservationRow({ category: 'rockfall', description: desc, observedAt: day(0.1), stationId: STATION, sector: '', locationNote: '' }, { externalId: id, now: new Date(), photoPath: path }))).id;
};
const oClean = await mkObs('Prueba E2E fase 8: foto limpia', cleanJpeg);
const oExif = await mkObs('Prueba E2E fase 8: foto con EXIF', exifJpeg);
const mId = (await submitMeasurement(buildPrecipitationRow({ stationId: STATION, periodStart: day(9), periodEnd: day(8), readingAt: day(8), status: 'zero', value: '', confirmedChecked: true, precipitationForm: '', snowMelted: false, snowMeltMethod: '', estimatedMin: '', notes: '' }, { externalId: crypto.randomUUID(), now: new Date() }))).id;
ck('Observador NO puede moderar (403)', /administración/.test(await err(moderateObservation({ observation_id: oClean, status: 'verified', reason: 'auto', publish_photo: true }))));
await supabase!.auth.signOut();

// ---------- Administración
await login('e2e-admin@example.invalid');
const r1 = await moderateObservation({ observation_id: oClean, status: 'verified', reason: 'Verificada en terreno', publish_photo: true });
ck('Publicar con foto limpia: foto pública creada', Boolean(r1.public_photo_path) && !r1.note, r1);
const pubResp = await fetch(publicPhotoUrl(r1.public_photo_path!));
const pubBytes = new Uint8Array(await pubResp.arrayBuffer());
ck('La foto pública es accesible sin sesión y sin EXIF', pubResp.status === 200 && !pubBytes.some((b, i) => b === 0xff && pubBytes[i + 1] === 0xe1), pubResp.status);

const r2 = await moderateObservation({ observation_id: oExif, status: 'published_unverified', reason: 'Publicar sin verificar', publish_photo: true });
ck('Foto con EXIF (cliente malicioso): el SERVIDOR se niega a publicarla', r2.public_photo_path === null && /metadatos/.test(r2.note ?? ''), r2);

const anon = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
const { data: pubObs } = await anon.from('observations').select('id, public_photo_path, moderation_status').in('id', [oClean, oExif]);
ck('Visitante: ve ambas publicadas, solo la limpia con foto',
  pubObs?.length === 2 && pubObs.find((o) => o.id === oClean)?.public_photo_path && !pubObs.find((o) => o.id === oExif)?.public_photo_path, pubObs);

await moderateObservation({ observation_id: oClean, status: 'rejected', reason: 'Duplicada con otro reporte', publish_photo: false });
const gone = await fetch(`${publicPhotoUrl(r1.public_photo_path!)}?t=${Date.now()}`);
const { data: afterReject } = await anon.from('observations').select('id').eq('id', oClean);
ck('Al rechazar: deja de ser pública y se retira la foto pública', afterReject?.length === 0 && gone.status >= 400, { visible: afterReject?.length, foto: gone.status });

await moderateObservation({ observation_id: oExif, status: 'needs_clarification', reason: '¿Puede indicar el kilómetro aproximado?', publish_photo: false });

// ---------- Estaciones
const code = `E2E-${Math.floor(Math.random() * 9000 + 1000)}`;
const sid = await createStation({ station_code: code, name: 'Estación de prueba E2E', sector: 'El Manzano', description: null, latitude_private: -33.59871, longitude_private: -70.38214, latitude_public: -33.6, longitude_public: -70.38, elevation_m: 900, elevation_verified: false, gauge_type: 'Botella con embudo', gauge_capacity_mm: 150, calibration_method: 'Probeta graduada', is_calibrated: true, installation_date: '2026-11-01', exposure_notes: null, installation_notes: null, status: 'operational', is_active: true, is_public: true });
const { error: anonPriv } = await anon.from('stations').select('latitude_private').eq('id', sid);
ck('Estación creada; el visitante NO puede leer su ubicación exacta', Boolean(sid) && Boolean(anonPriv), anonPriv);
const st = (await listAllStations()).find((s) => s.id === sid)!;
await updateStation(sid, { ...st, description: null, exposure_notes: 'Reubicada lejos del alero', installation_notes: null, latitude_private: -33.59901, longitude_private: -70.38199 } as never);
const audSt = await listAuditLogs({ page: 0, entity: 'station', actionLike: 'updated' });
const cambios = (audSt.rows.find((r) => r.entity_id === sid)?.metadata as { cambios?: Record<string, { antes: unknown; despues: unknown }> })?.cambios;
ck('Bitácora registra el cambio de ubicación (antes → después)', cambios?.latitude_private?.antes === -33.59871 && cambios?.latitude_private?.despues === -33.59901, cambios);

// ---------- Corrección y validación de mediciones
ck('Corrección inválida (traza con número) se rechaza con mensaje claro', /check|traza|válida/i.test(await err(correctMeasurement(mId, { measurement_status: 'trace' }, 'Prueba inválida'))));
await correctMeasurement(mId, { measurement_status: 'quantified', value: 3.2 }, 'Relectura: el observador confirmó 3,2 mm');
await setValidation(mId, 'validated', 'Revisada');
const revs = await listRevisions(mId);
ck('Corrección + validación quedan versionadas con motivo (versión original conservada)',
  revs.length === 2 && revs.some((r) => (r.previous_version as { measurement_status: string }).measurement_status === 'zero'), revs.map((r) => r.reason));

// ---------- Parámetros, limpieza y bitácora
await updateSetting('validation.precipitation_mm_max', 280);
await updateSetting('validation.precipitation_mm_max', 300);
const audSet = await listAuditLogs({ page: 0, entity: 'system_setting', actionLike: '' });
ck('Cambios de parámetros quedan en la bitácora', audSet.rows.length >= 2);
ck('Limpieza de simulados se NIEGA si hay datos reales en estaciones simuladas', /reales/.test(await err(purgeSimulatedData())));
const audAll = await listAuditLogs({ page: 0, entity: 'all', actionLike: '' });
const acts = new Set(audAll.rows.map((r) => r.action));
ck('Bitácora con moderación, estación, corrección y validación', ['observation.moderated', 'station.created', 'station.updated', 'measurement.corrected', 'measurement.validation_changed'].every((a) => acts.has(a)), [...acts]);
await supabase!.auth.signOut();

// ---------- Observador ve la aclaración pedida
await login('e2e-f4@example.invalid');
const { data: mine } = await supabase!.from('observations').select('moderation_status, moderation_note').eq('id', oExif).single();
ck('El observador ve la aclaración solicitada', mine?.moderation_status === 'needs_clarification' && /kilómetro/.test(mine.moderation_note ?? ''), mine);
await supabase!.auth.signOut();

const dsAnon = await fetchPublicDataset(7);
ck('Panel público: la observación en aclaración NO es pública', !dsAnon.observations.some((o) => o.id === oExif));

console.log(R.join('\n'));
console.log(`Total ${R.length} · Fallidas ${R.filter((r) => r.startsWith('FAIL')).length}`);
console.log(`STATION_CREATED=${sid}`);

// ---------- Consultas de los paneles (regresión: el panel de revisión pedía una columna sin permiso)
{
  const { listMeasurementsForReview } = await import('@/services/admin/reviewService');
  const { listObservationsForModeration } = await import('@/services/admin/moderationService');
  await login('e2e-admin@example.invalid');
  const rev = await err(listMeasurementsForReview(['flagged', 'pending_review', 'validated'], true));
  const mod = await err(listObservationsForModeration(['pending_review', 'needs_clarification']));
  const aud = await err(listAuditLogs({ page: 0, entity: 'all', actionLike: '' }));
  console.log(`${rev === 'OK' && mod === 'OK' && aud === 'OK' ? 'PASS' : 'FAIL'} Las consultas de los paneles de administración responden → ${JSON.stringify({ rev, mod, aud })}`);
  await supabase!.auth.signOut();
}
