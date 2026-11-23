import { requireSupabase } from '@/services/supabase/requireClient';
import type { Enums } from '@/types/database.types';

const COLS =
  'id, variable_type, value, unit, measurement_status, measured_at, period_start, period_end, received_at_server, entered_at_client, station_id, source, observer_id, device_id, precipitation_form, estimated_min_value, snow_melt_method, sensor_conditions, instrument_type, validation_status, notes, updated_at';

export async function listMeasurementsForReview(statuses: Enums<'validation_status'>[], includeSimulated: boolean) {
  let q = requireSupabase()
    .from('measurements')
    .select(COLS)
    .in('validation_status', statuses)
    .order('received_at_server', { ascending: false })
    .limit(100);
  if (!includeSimulated) q = q.neq('source', 'simulated');
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
export type ReviewItem = Awaited<ReturnType<typeof listMeasurementsForReview>>[number];

export async function listRevisions(measurementId: string) {
  const { data, error } = await requireSupabase()
    .from('measurement_revisions')
    .select('id, previous_version, new_version, changed_by, reason, changed_at')
    .eq('measurement_id', measurementId)
    .order('changed_at', { ascending: false });
  if (error) throw error;
  return data;
}

export async function correctMeasurement(id: string, changes: Record<string, unknown>, reason: string) {
  const { error } = await requireSupabase().rpc('admin_correct_measurement', {
    p_measurement_id: id,
    p_changes: changes as never,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function setValidation(id: string, status: Enums<'validation_status'>, reason: string) {
  const { error } = await requireSupabase().rpc('admin_set_measurement_validation', {
    p_measurement_id: id,
    p_status: status,
    p_reason: reason,
  });
  if (error) throw error;
}
