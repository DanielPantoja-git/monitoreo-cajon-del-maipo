import type { TablesInsert } from '@/types/database.types';
import { requireSupabase } from '@/services/supabase/requireClient';

export interface SubmitResult {
  id: string;
  validationStatus: string;
  systemNote: string | null;
  alreadySaved: boolean;
}

const systemNoteOf = (notes: string | null) =>
  notes?.split('\n').find((l) => l.startsWith('[Sistema]'))?.replace('[Sistema] ', '') ?? null;

/**
 * Inserta una medición. Idempotente: si el mismo external_id ya fue guardado
 * (reintento tras un corte), devuelve el registro existente sin duplicar.
 */
export async function submitMeasurement(row: TablesInsert<'measurements'>): Promise<SubmitResult> {
  const sb = requireSupabase();
  // source y observer_id los fija el servidor; no se envían.
  const { source: _source, observer_id: _observer, ...payload } = row;
  const { data, error } = await sb
    .from('measurements')
    .insert(payload as TablesInsert<'measurements'>)
    .select('id, validation_status, notes')
    .single();
  if (error?.code === '23505' && row.external_id) {
    const { data: existing } = await sb
      .from('measurements')
      .select('id, validation_status, notes')
      .eq('external_id', row.external_id)
      .maybeSingle();
    if (existing)
      return { id: existing.id, validationStatus: existing.validation_status, systemNote: systemNoteOf(existing.notes), alreadySaved: true };
  }
  if (error) throw error;
  return { id: data.id, validationStatus: data.validation_status, systemNote: systemNoteOf(data.notes), alreadySaved: false };
}

/** Fin de la última lectura comunitaria de la estación (para encadenar períodos). */
export async function getLastPrecipitationEnd(stationId: string): Promise<string | null> {
  const { data } = await requireSupabase()
    .from('measurements')
    .select('period_end')
    .eq('station_id', stationId)
    .eq('variable_type', 'precipitation')
    .eq('source', 'community')
    .neq('validation_status', 'rejected')
    .not('period_end', 'is', null)
    .order('period_end', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.period_end ?? null;
}

/** Lecturas que se superponen con el período propuesto (aviso previo, no bloquea). */
export async function findOverlappingReadings(stationId: string, startIso: string, endIso: string) {
  const { data, error } = await requireSupabase()
    .from('measurements')
    .select('id, period_start, period_end, measurement_status, value')
    .eq('station_id', stationId)
    .eq('variable_type', 'precipitation')
    .eq('source', 'community')
    .neq('validation_status', 'rejected')
    .lt('period_start', endIso)
    .gt('period_end', startIso)
    .limit(5);
  if (error) return [];
  return data;
}

export async function listMyMeasurements(userId: string, limit = 20) {
  const { data, error } = await requireSupabase()
    .from('measurements')
    .select('id, variable_type, value, unit, measurement_status, measured_at, period_start, period_end, received_at_server, station_id, validation_status, estimated_min_value, notes, source, device_id, time_quality, precipitation_form, snow_melt_method, timezone, created_at, updated_at, calibration_reference, instrument_type, sensor_conditions')
    .eq('observer_id', userId)
    .order('received_at_server', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}
