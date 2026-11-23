import { requireSupabase } from '@/services/supabase/requireClient';

export const PUBLIC_STATION_COLUMNS =
  'id, station_code, name, sector, latitude_public, longitude_public, gauge_type, gauge_capacity_mm, status, is_active, is_public, is_simulated';

/** Estaciones asignadas (o todas, si es admin) con ubicación exacta. */
export async function getMyStations() {
  const { data, error } = await requireSupabase().rpc('get_my_stations');
  if (error) throw error;
  return data;
}

/** Estaciones visibles para quien consulta (sin coordenadas privadas). */
export async function listStations() {
  const { data, error } = await requireSupabase()
    .from('stations')
    .select(PUBLIC_STATION_COLUMNS)
    .order('station_code');
  if (error) throw error;
  return data;
}
