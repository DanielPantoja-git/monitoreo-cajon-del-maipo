import { fetchPublicDataset, applyFilters, DEFAULT_FILTERS } from '@/services/measurements/repository';
import { summarizePrecipitation } from '@/utils/precipitation';
const t0 = Date.now();
const d30 = await fetchPublicDataset(30);
const ms30 = Date.now() - t0;
const d7 = await fetchPublicDataset(7);
const byVar = (d: typeof d30) => ({
  precip: d.measurements.filter((m) => m.variableType === 'precipitation').length,
  temp: d.measurements.filter((m) => m.variableType === 'temperature').length,
});
const keys = Object.keys(d30.measurements[0] ?? {});
console.log(JSON.stringify({
  ms30, stations: d30.stations.length, devices: d30.devices.map((x) => x.code), obs: d30.observations.map((o) => o.moderationStatus),
  d30: byVar(d30), d7: byVar(d7), hasSimulated: d30.hasSimulated, hasReal: d30.hasReal, lastReceivedAt: d30.lastReceivedAt,
  observerIdLeak: keys.includes('observerId') || keys.includes('observer_id'),
  deviceCodeResolved: d30.measurements.some((m) => m.deviceCode === 'SIM-001'),
  nullsPreserved: d30.measurements.filter((m) => ['trace', 'not_measured', 'snow', 'overflow', 'doubtful'].includes(m.status)).every((m) => m.value === null),
  overflowLowerBound: d30.measurements.find((m) => m.status === 'overflow')?.estimatedMinValue,
}, null, 1));
const sim01 = d30.stations.find((s) => s.code === 'SIM-01')!;
const now = new Date();
const sum = summarizePrecipitation(d30.measurements, sim01.id, new Date(now.getTime() - 7 * 86400000), now);
console.log('Resumen SIM-01 7 días (cliente):', JSON.stringify({ total: sum.totalMm, counted: sum.countedReadings, trace: sum.traceCount, missing: sum.missingCount, partial: sum.partialIntervals.length }));
console.log('filtro real =', applyFilters(d30.measurements, { ...DEFAULT_FILTERS, days: 30, source: 'real' }).length);
