// =============================================================================
// E2E Fase 7: ESP32 simulado → Edge Function ingest-measurement → base real.
// Requiere fase7_setup.sql. Limpieza: fase7_cleanup.sql.
//   node supabase/tests/e2e/fase7_ingest.mjs
// Usa SOLO la clave publicable (cuentas e2e) y la credencial del dispositivo.
// =============================================================================
import { createClient } from '@supabase/supabase-js';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadQueue, saveQueue, generateReadings, flush } from '../../../scripts/esp32-simulator/simulator.mjs';

const env = Object.fromEntries(readFileSync('.env.production', 'utf8').split('\n')
  .filter((l) => /^VITE_/.test(l)).map((l) => l.split('=').map((s) => s.trim())));
const URL = env.VITE_SUPABASE_URL, ANON = env.VITE_SUPABASE_ANON_KEY;
const R = [];
const ck = (n, ok, d = '') => R.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`);
const client = () => createClient(URL, ANON, { auth: { persistSession: false } });
const login = async (email) => { const c = client(); const { error } = await c.auth.signInWithPassword({ email, password: 'E2e-Prueba-2026' }); if (error) throw error; return c; };
const post = (headers, body) => fetch(`${URL}/functions/v1/ingest-measurement`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

const CFG = { precipitation: { ml_per_tip: 10, funnel_area_cm2: 109.29, pulses_per_tip: 1 }, temperature: { sensor: 'DHT11', shielded: false } };

// ---------- Responsable registra su dispositivo (como en la página Dispositivos)
const resp = await login('e2e-resp@example.invalid');
const { data: st } = await resp.rpc('get_manageable_stations');
ck('E1 el responsable ve solo su estación gestionable (SIM-04)', st?.length === 1 && st[0].station_code === 'SIM-04', st);
const { data: created, error: cErr } = await resp.rpc('device_create', { p_station_id: st[0].id, p_device_code: 'e2e-f7', p_name: 'Nodo E2E', p_sensor_configuration: CFG });
const code = created?.[0]?.device_code, key = created?.[0]?.secret, devId = created?.[0]?.device_id;
ck('E2 alta por la API real: código normalizado y clave de 32 caracteres', code === 'E2E-F7' && key?.length === 32, cErr ?? created);
const { error: hashErr } = await resp.from('devices').select('credential_hash').eq('id', devId);
ck('E3 el hash no se puede leer por la API', !!hashErr, hashErr);
const { data: otherSt } = await client().from('stations').select('id').eq('station_code', 'SIM-01').single();
const { error: foreignErr } = await resp.rpc('device_create', { p_station_id: otherSt.id, p_device_code: 'E2E-X', p_name: 'x', p_sensor_configuration: CFG });
ck('E4 el responsable NO registra en otra estación', foreignErr?.code === '42501', foreignErr);

// ---------- Errores de autenticación y forma
let r = await post({}, { readings: [] });
ck('E5 sin credencial → 401', r.status === 401, r.status);
r = await post({ 'X-Device-Code': code, 'X-Device-Key': 'x'.repeat(32) }, { readings: [] });
const badKey = await r.json();
r = await post({ 'X-Device-Code': 'E2E-NOEXISTE', 'X-Device-Key': 'x'.repeat(32) }, { readings: [] });
const noDev = await r.json();
ck('E6 clave incorrecta y código inexistente → misma respuesta 401', r.status === 401 && JSON.stringify(badKey) === JSON.stringify(noDev), [badKey, noDev]);
r = await post({ 'X-Device-Code': code, 'X-Device-Key': key }, '{"readings": "no"}');
ck('E7 contenido inválido → 400 sin tocar la base', r.status === 400, await r.json());
r = await post({ 'X-Device-Code': code, 'X-Device-Key': key }, { readings: [], firmware: 'x'.repeat(40_000) });
ck('E8 cuerpo demasiado grande → 413', r.status === 413, r.status);

// ---------- Nodo sin conexión: la cola se conserva
const dir = mkdtempSync(join(tmpdir(), 'sjm-sim-'));
const qfile = join(dir, 'cola.json');
let q = loadQueue(qfile); q.node_id = 'E2E'; q.boot_count = 1;
const pulsesByHour = { 3: 3, 2: 0, 1: 1 };
generateReadings(q, 3, { pulses: (h) => pulsesByHour[h] });
saveQueue(qfile, q);
const offline = await flush(q, { url: 'http://127.0.0.1:9', code, key, timeoutMs: 3000 });
saveQueue(qfile, q);
ck('E9 sin red: no se borra nada de la cola', offline.http === 'network_error' && loadQueue(qfile).items.length === 3, offline);

// ---------- Vuelve la conexión
q = loadQueue(qfile);
const sent = [...q.items];
const online = await flush(q, { url: URL, code, key });
saveQueue(qfile, q);
ck('E10 con red: 3 lecturas aceptadas y la cola queda vacía',
  online.http === 200 && online.body.results.every((x) => x.status === 'accepted') && loadQueue(qfile).items.length === 0, online);

// ---------- Respuesta perdida: el nodo reenvía lo mismo
const q2 = { boot_count: 1, seq: 0, items: sent };
const resend = await flush(q2, { url: URL, code, key });
ck('E11 reenvío tras respuesta perdida: "duplicate" y se retira de la cola',
  resend.http === 200 && resend.body.results.every((x) => x.status === 'duplicate') && q2.items.length === 0, resend);

// ---------- Datos en la base (vistos por la administración)
const adm = await login('e2e-admin@example.invalid');
const { data: rows } = await adm.from('measurements').select('external_id, value, measurement_status, source, observer_id, time_quality, period_start, period_end')
  .eq('device_id', devId).order('period_end');
const mm = (p) => Math.round((p * 10 / 109.29) * 10 * 100) / 100;
ck('E12 exactamente 3 mediciones (sin duplicados)', rows?.length === 3, rows);
ck('E13 mm calculados en el servidor: 3 → 2,74; 0 → 0 mm; 1 → 0,91',
  rows?.[0]?.value === mm(3) && rows?.[1]?.measurement_status === 'zero' && rows?.[2]?.value === mm(1), rows?.map((x) => [x.value, x.measurement_status]));
ck('E14 origen automático, sin autor humano, hora NTP',
  rows?.every((x) => x.source === 'automatic' && x.observer_id === null && x.time_quality === 'ntp'), rows);
const { data: pub } = await client().from('measurements').select('id, value').eq('device_id', devId);
ck('E15 el público ve las mediciones automáticas (sin datos personales)', pub?.length === 3, pub);
const { data: evs } = await resp.from('device_events').select('event_type, metadata').eq('device_id', devId).order('received_at');
const ingestEv = evs?.find((e) => e.event_type === 'ingest' && e.metadata?.accepted === 3);
ck('E16 el responsable ve los eventos: humedad y temperatura (sin abrigo) como dato técnico',
  !!ingestEv && ingestEv.metadata.environment?.length === 3 && ingestEv.metadata.firmware === 'sim-1.0.0', evs);
const { data: dev } = await resp.from('devices').select('last_seen_at, time_quality, is_active').eq('id', devId).single();
ck('E17 último contacto y calidad de hora actualizados', !!dev?.last_seen_at && dev.time_quality === 'ntp', dev);

// ---------- Revocación por el responsable
const { error: revErr } = await resp.rpc('device_revoke', { p_device_id: devId, p_reason: 'Prueba E2E de revocación' });
q = { boot_count: 2, seq: 10, node_id: 'E2E', items: [] };
generateReadings(q, 1, { pulses: 2 });
const afterRevoke = await flush(q, { url: URL, code, key });
ck('E18 tras revocar: 401 y la lectura se CONSERVA en la cola del nodo',
  !revErr && afterRevoke.http === 401 && q.items.length === 1, [revErr, afterRevoke]);

console.log(R.join('\n'));
console.log(`Total: ${R.length} · Fallidas: ${R.filter((x) => x.startsWith('FAIL')).length}`);
process.exit(0);
