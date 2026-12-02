// =============================================================================
// Simulador de nodo ESP32 (Fase 7). Se comporta como el firmware:
//  - cada intervalo genera una lectura { message_id, period_start, period_end, pulses, ... }
//  - la guarda PRIMERO en una cola persistente (archivo JSON = LittleFS del ESP32)
//  - envía la cola en lotes de hasta 48 a /functions/v1/ingest-measurement
//  - borra de la cola solo lo que el servidor respondió (accepted / duplicate /
//    rejected / event_only). Ante error de red o 5xx, conserva todo y reintenta.
//
// Uso (CLI):
//   SJM_URL=https://<proyecto>.supabase.co DEVICE_CODE=SGB-01 DEVICE_KEY=… \
//   node scripts/esp32-simulator/simulator.mjs --hours 3 [--offline] [--queue cola.json]
//
// Nunca usa la service_role: solo el código y la clave del dispositivo.
// =============================================================================
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

export const FIRMWARE = 'sim-1.0.0';

export function loadQueue(file) {
  if (!existsSync(file)) return { boot_count: 0, seq: 0, items: [] };
  return JSON.parse(readFileSync(file, 'utf8'));
}
export function saveQueue(file, q) {
  writeFileSync(file + '.tmp', JSON.stringify(q, null, 2));
  renameSync(file + '.tmp', file); // escritura atómica (como en flash)
}

/**
 * Genera lecturas horarias hasta la última hora completa.
 * Igual que el firmware: cada intervalo empieza donde terminó el último
 * guardado (q.last_end), así nunca hay intervalos superpuestos aunque el nodo
 * se reinicie. Sin historial, cubre las últimas `hours` horas.
 */
export function generateReadings(q, hours, { endAt = new Date(), pulses } = {}) {
  const end = new Date(endAt);
  end.setUTCMinutes(0, 0, 0);
  const H = 3_600_000;
  let start = q.last_end ? new Date(q.last_end) : new Date(end.getTime() - hours * H);
  const out = [];
  for (let ps = start; ps.getTime() + H <= end.getTime(); ps = new Date(ps.getTime() + H)) {
    const pe = new Date(ps.getTime() + H);
    const left = Math.round((end.getTime() - pe.getTime()) / H) + 1; // 1 = el intervalo más reciente
    q.seq += 1;
    out.push({
      message_id: `${q.node_id ?? 'SIM'}-${String(q.seq).padStart(6, '0')}`,
      period_start: ps.toISOString(),
      period_end: pe.toISOString(),
      pulses: typeof pulses === 'function' ? pulses(left) : pulses ?? Math.floor(Math.random() * 4),
      temperature_c: Math.round((8 + Math.random() * 6) * 10) / 10,
      humidity_pct: Math.round(60 + Math.random() * 30),
    });
    q.last_end = pe.toISOString();
  }
  q.items.push(...out);
  return out;
}

/** Envía la cola. Devuelve { sent, removed, kept, http, body }. */
export async function flush(q, { url, code, key, timeQuality = 'ntp', fetchImpl = fetch, timeoutMs = 15000 }) {
  if (q.items.length === 0) return { sent: 0, removed: 0, kept: 0, http: null, body: null };
  const batch = q.items.slice(0, 48);
  let res, body;
  try {
    res = await fetchImpl(`${url}/functions/v1/ingest-measurement`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Code': code, 'X-Device-Key': key },
      body: JSON.stringify({ time_quality: timeQuality, firmware: FIRMWARE, rssi: -67, uptime_s: 3600, boot_count: q.boot_count, readings: batch }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    body = await res.json().catch(() => null);
  } catch (e) {
    return { sent: batch.length, removed: 0, kept: q.items.length, http: 'network_error', body: String(e?.message ?? e) };
  }
  if (res.status >= 500 || res.status === 429) {
    return { sent: batch.length, removed: 0, kept: q.items.length, http: res.status, body };
  }
  if (res.status !== 200 || !body?.ok) {
    // 401/403/409: credencial o estado. NO se borra nada: se conserva hasta que la persona lo resuelva.
    return { sent: batch.length, removed: 0, kept: q.items.length, http: res.status, body };
  }
  const answered = new Set(body.results.map((r) => r.message_id));
  const before = q.items.length;
  q.items = q.items.filter((i) => !answered.has(i.message_id));
  return { sent: batch.length, removed: before - q.items.length, kept: q.items.length, http: 200, body };
}

// ------------------------------------------------------------------ CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
  const url = process.env.SJM_URL, code = process.env.DEVICE_CODE, key = process.env.DEVICE_KEY;
  if (!url || !code || !key) { console.error('Defina SJM_URL, DEVICE_CODE y DEVICE_KEY'); process.exit(2); }
  const file = arg('--queue', `cola-${code}.json`);
  const q = loadQueue(file);
  q.node_id ??= randomUUID().slice(0, 8).toUpperCase();
  q.boot_count += 1;
  const gen = generateReadings(q, Number(arg('--hours', '1')));
  saveQueue(file, q);
  console.log(`Generadas ${gen.length} lecturas; en cola: ${q.items.length}`);
  if (process.argv.includes('--offline')) { console.log('Modo sin conexión: no se envía.'); process.exit(0); }
  while (q.items.length) {
    const r = await flush(q, { url, code, key });
    saveQueue(file, q);
    console.log(`HTTP ${r.http} · enviadas ${r.sent} · retiradas ${r.removed} · en cola ${r.kept}`, r.body?.results ?? r.body ?? '');
    if (r.removed === 0) break;
  }
}
