import type {
  DeviceSummary,
  Measurement,
  MeasurementSource,
  Observation,
  Station,
  VariableType,
} from '@/types/domain';
import { generateSimulatedDataset } from './simulated';
import { SIMULATED_STATIONS } from '@/services/stations/simulated';

/**
 * Capa de acceso a datos públicos. En Fase 1 entrega SOLO datos simulados.
 * En Fase 2/5 se reemplaza la implementación por consultas a Supabase
 * (vistas públicas sin coordenadas privadas) sin cambiar la interfaz.
 *
 * Importante (PROMPT §8.6): esta capa representa la información CENTRAL.
 * Nunca incluye registros pendientes que existan solo en un teléfono.
 */

export interface PublicDataset {
  stations: Station[];
  measurements: Measurement[];
  /** Solo observaciones publicadas (verificadas o publicadas sin verificar). */
  observations: Observation[];
  devices: DeviceSummary[];
  fetchedAt: string;
  isSimulated: boolean;
}

const PUBLIC_MODERATION = new Set(['published_unverified', 'verified']);

export async function fetchPublicDataset(): Promise<PublicDataset> {
  const data = generateSimulatedDataset(new Date());
  return {
    stations: SIMULATED_STATIONS,
    measurements: data.measurements,
    observations: data.observations.filter((o) => PUBLIC_MODERATION.has(o.moderationStatus)),
    devices: data.devices,
    fetchedAt: data.generatedAt,
    isSimulated: true,
  };
}

export interface MeasurementFilters {
  days: number;
  stationId: string | 'all';
  variable: VariableType | 'all';
  source: MeasurementSource | 'all';
}

export const DEFAULT_FILTERS: MeasurementFilters = {
  days: 7,
  stationId: 'all',
  variable: 'all',
  source: 'all',
};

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
    if (f.source !== 'all' && m.source !== f.source) return false;
    return true;
  });
}
