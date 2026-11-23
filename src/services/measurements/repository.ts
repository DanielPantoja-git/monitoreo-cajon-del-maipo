import type {
  DeviceSummary,
  Measurement,
  MeasurementSource,
  Observation,
  Station,
  VariableType,
} from '@/types/domain';
import type { Tables } from '@/types/database.types';
import { requireSupabase } from '@/services/supabase/requireClient';

/**
 * Capa de acceso a datos públicos (Fase 5): consultas reales a Supabase.
 * Solo columnas autorizadas para visitantes; las políticas RLS filtran
 * estaciones no públicas, mediciones rechazadas y observaciones no publicadas.
 *
 * PROMPT §8.6: representa la información CENTRAL. Nunca incluye registros
 * pendientes que existan solo en un teléfono.
 */

const STATION_COLS =
  'id, station_code, name, sector, latitude_public, longitude_public, gauge_type, gauge_capacity_mm, is_active, is_simulated';
const MEASUREMENT_COLS =
  'id, variable_type, value, unit, measurement_status, measured_at, period_start, period_end, received_at_server, time_quality, station_id, source, device_id, precipitation_form, estimated_min_value, validation_status, notes';
const OBSERVATION_COLS =
  'id, category, description, observed_at, received_at_server, station_id, sector, moderation_status, source, public_photo_path';
const DEVICE_COLS = 'id, device_code, name, station_id, last_seen_at, is_active, is_simulated';

type StationRow = Pick<Tables<'stations'>, 'id' | 'station_code' | 'name' | 'sector' | 'latitude_public' | 'longitude_public' | 'gauge_type' | 'gauge_capacity_mm' | 'is_active' | 'is_simulated'>;
type MeasurementRow = Pick<Tables<'measurements'>, 'id' | 'variable_type' | 'value' | 'unit' | 'measurement_status' | 'measured_at' | 'period_start' | 'period_end' | 'received_at_server' | 'time_quality' | 'station_id' | 'source' | 'device_id' | 'precipitation_form' | 'estimated_min_value' | 'validation_status' | 'notes'>;
type ObservationRow = Pick<Tables<'observations'>, 'id' | 'category' | 'description' | 'observed_at' | 'received_at_server' | 'station_id' | 'sector' | 'moderation_status' | 'source' | 'public_photo_path'>;
type DeviceRow = Pick<Tables<'devices'>, 'id' | 'device_code' | 'name' | 'station_id' | 'last_seen_at' | 'is_active' | 'is_simulated'>;

export const mapStation = (r: StationRow): Station => ({
  id: r.id,
  code: r.station_code,
  name: r.name,
  sector: r.sector,
  latitudePublic: r.latitude_public,
  longitudePublic: r.longitude_public,
  gaugeType: r.gauge_type ?? '',
  gaugeCapacityMm: r.gauge_capacity_mm,
  isActive: r.is_active,
  isSimulated: r.is_simulated,
});

export const mapMeasurement = (r: MeasurementRow, deviceCodes: Map<string, string>): Measurement => ({
  id: r.id,
  variableType: r.variable_type,
  value: r.value === null ? null : Number(r.value),
  unit: r.unit as Measurement['unit'],
  status: r.measurement_status,
  measuredAt: r.measured_at,
  periodStart: r.period_start,
  periodEnd: r.period_end,
  receivedAtServer: r.received_at_server,
  timeQuality: r.time_quality,
  stationId: r.station_id,
  source: r.source,
  deviceCode: r.device_id ? (deviceCodes.get(r.device_id) ?? null) : null,
  precipitationForm: r.precipitation_form,
  estimatedMinValue: r.estimated_min_value === null ? null : Number(r.estimated_min_value),
  validationStatus: r.validation_status,
  notes: r.notes,
});

export const mapObservation = (r: ObservationRow, stationSector: Map<string, string>): Observation => ({
  id: r.id,
  category: r.category,
  description: r.description,
  observedAt: r.observed_at,
  receivedAtServer: r.received_at_server,
  stationId: r.station_id,
  sector: r.sector ?? (r.station_id ? (stationSector.get(r.station_id) ?? '—') : '—'),
  moderationStatus: r.moderation_status,
  source: r.source,
  hasPhoto: Boolean(r.public_photo_path),
  publicPhotoPath: r.public_photo_path,
});

export const mapDevice = (r: DeviceRow): DeviceSummary => ({
  code: r.device_code,
  name: r.name,
  stationId: r.station_id,
  lastSeenAt: r.last_seen_at,
  isActive: r.is_active,
  isSimulated: r.is_simulated,
});

export interface PublicDataset {
  stations: Station[];
  measurements: Measurement[];
  observations: Observation[];
  devices: DeviceSummary[];
  fetchedAt: string;
  /** Fecha de la última recepción en el servidor (cualquier origen). */
  lastReceivedAt: string | null;
  hasSimulated: boolean;
  hasReal: boolean;
  rangeStart: string;
}

const PAGE = 1000;

/** PostgREST limita filas por respuesta: se pagina hasta traer todo el rango. */
async function fetchAllMeasurements(fromIso: string): Promise<MeasurementRow[]> {
  const sb = requireSupabase();
  const out: MeasurementRow[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await sb
      .from('measurements')
      .select(MEASUREMENT_COLS)
      .gte('measured_at', fromIso)
      .order('measured_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    out.push(...(data as MeasurementRow[]));
    if (data.length < PAGE) return out;
    if (offset > 50 * PAGE) throw new Error('Rango demasiado grande: acote las fechas.');
  }
}

/**
 * @param days días hacia atrás desde ahora. Se trae 1 día extra para incluir
 *        intervalos que cruzan el inicio (se informan como parciales, no se reparten).
 */
export async function fetchPublicDataset(days: number): Promise<PublicDataset> {
  const sb = requireSupabase();
  const now = new Date();
  const rangeStart = new Date(now.getTime() - days * 86_400_000);
  const queryFrom = new Date(rangeStart.getTime() - 86_400_000).toISOString();
  const obsFrom = new Date(now.getTime() - Math.max(days, 90) * 86_400_000).toISOString();

  const [stationsRes, devicesRes, measRows, obsRes, lastRes] = await Promise.all([
    sb.from('stations').select(STATION_COLS).order('station_code'),
    sb.from('devices').select(DEVICE_COLS),
    fetchAllMeasurements(queryFrom),
    sb.from('observations').select(OBSERVATION_COLS).gte('observed_at', obsFrom).order('observed_at', { ascending: false }).limit(500),
    sb.from('measurements').select('received_at_server').order('received_at_server', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (stationsRes.error) throw stationsRes.error;
  if (devicesRes.error) throw devicesRes.error;
  if (obsRes.error) throw obsRes.error;

  const stations = (stationsRes.data as StationRow[]).map(mapStation);
  const deviceRows = devicesRes.data as DeviceRow[];
  const deviceCodes = new Map(deviceRows.map((d) => [d.id, d.device_code]));
  const sectors = new Map(stations.map((s) => [s.id, s.sector]));
  const measurements = measRows.map((r) => mapMeasurement(r, deviceCodes));
  const observations = (obsRes.data as ObservationRow[]).map((r) => mapObservation(r, sectors));
  const all = [...measurements.map((m) => m.source), ...observations.map((o) => o.source)];

  return {
    stations,
    measurements,
    observations,
    devices: deviceRows.map(mapDevice),
    fetchedAt: now.toISOString(),
    lastReceivedAt: lastRes.data?.received_at_server ?? null,
    hasSimulated: all.includes('simulated'),
    hasReal: all.some((s) => s !== 'simulated'),
    rangeStart: rangeStart.toISOString(),
  };
}

/** 'real' = comunidad + automático (excluye simulados). */
export type SourceFilter = MeasurementSource | 'real' | 'all';

export interface MeasurementFilters {
  days: number;
  stationId: string | 'all';
  variable: VariableType | 'all';
  source: SourceFilter;
}

export const DEFAULT_FILTERS: MeasurementFilters = {
  days: 7,
  stationId: 'all',
  variable: 'all',
  source: 'all',
};

/** Origen por defecto: si existen datos reales, NO se muestran simulados (PROMPT §15, §20). */
export const defaultSourceFor = (d: Pick<PublicDataset, 'hasReal'>): SourceFilter => (d.hasReal ? 'real' : 'all');

export function matchesSource(source: MeasurementSource, filter: SourceFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'real') return source !== 'simulated';
  return source === filter;
}

export function applyFilters(
  measurements: readonly Measurement[],
  f: MeasurementFilters,
  now = new Date(),
): Measurement[] {
  const from = now.getTime() - f.days * 86_400_000;
  return measurements.filter((m) => {
    const ref = new Date(m.periodEnd ?? m.measuredAt).getTime();
    if (ref < from) return false;
    if (f.stationId !== 'all' && m.stationId !== f.stationId) return false;
    if (f.variable !== 'all' && m.variableType !== f.variable) return false;
    return matchesSource(m.source, f.source);
  });
}

/**
 * Para gráficos y acumulados: nunca se mezclan simulados con reales.
 * Si en la selección hay datos reales, se descartan los simulados.
 */
export function withoutSimulatedIfReal<T extends { source: MeasurementSource }>(list: readonly T[]): {
  items: T[];
  droppedSimulated: number;
} {
  const hasReal = list.some((m) => m.source !== 'simulated');
  if (!hasReal) return { items: [...list], droppedSimulated: 0 };
  const items = list.filter((m) => m.source !== 'simulated');
  return { items, droppedSimulated: list.length - items.length };
}
