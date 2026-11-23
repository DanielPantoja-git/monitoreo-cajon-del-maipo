import { requireSupabase } from '@/services/supabase/requireClient';
import type { Enums, TablesInsert } from '@/types/database.types';

/** Todas las estaciones con ubicación exacta (solo admin, vía RPC). */
export async function listAllStations() {
  const { data, error } = await requireSupabase().rpc('get_my_stations');
  if (error) throw error;
  return data;
}
export type AdminStation = Awaited<ReturnType<typeof listAllStations>>[number];

export interface StationInput {
  station_code: string;
  name: string;
  sector: string;
  description: string | null;
  latitude_private: number | null;
  longitude_private: number | null;
  latitude_public: number;
  longitude_public: number;
  elevation_m: number | null;
  elevation_verified: boolean;
  gauge_type: string | null;
  gauge_capacity_mm: number | null;
  calibration_method: string | null;
  is_calibrated: boolean;
  installation_date: string | null;
  exposure_notes: string | null;
  installation_notes: string | null;
  status: Enums<'station_status'>;
  is_active: boolean;
  is_public: boolean;
}

const EDITABLE: (keyof StationInput)[] = [
  'station_code', 'name', 'sector', 'description', 'latitude_private', 'longitude_private',
  'latitude_public', 'longitude_public', 'elevation_m', 'elevation_verified', 'gauge_type',
  'gauge_capacity_mm', 'calibration_method', 'is_calibrated', 'installation_date',
  'exposure_notes', 'installation_notes', 'status', 'is_active', 'is_public',
];
/** Solo campos editables (nunca id, is_simulated, created_by, etc.). */
export function pickStationInput(src: Partial<StationInput> & Record<string, unknown>): StationInput {
  return Object.fromEntries(EDITABLE.map((k) => [k, src[k] ?? null])) as unknown as StationInput;
}

// Al insertar/actualizar solo se pide de vuelta el id: las columnas privadas
// no son legibles por API (se leen únicamente vía get_my_stations).
export async function createStation(input: StationInput) {
  const { data, error } = await requireSupabase()
    .from('stations')
    .insert(pickStationInput(input as never) as TablesInsert<'stations'>)
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

export async function updateStation(id: string, input: StationInput) {
  const { error } = await requireSupabase().from('stations').update(pickStationInput(input as never)).eq('id', id);
  if (error) throw error;
}
