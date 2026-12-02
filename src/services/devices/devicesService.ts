import { requireSupabase } from '@/services/supabase/requireClient';
import type { Json } from '@/types/database.types';

/**
 * Dispositivos ESP32 (Fase 7). La autorización real está en la base:
 * - lectura: RLS (responsable de la estación o administración);
 * - escritura: SOLO por RPC (device_create/update/rotate_credential/revoke).
 * La clave se recibe UNA vez (al crear o rotar) y nunca se guarda en el navegador.
 */

export interface SensorConfiguration {
  precipitation?: { ml_per_tip: number; funnel_area_cm2: number; pulses_per_tip: 1 | 2 };
  temperature?: { sensor?: string; shelter?: string; shielded: boolean };
}

export const INGEST_PATH = '/functions/v1/ingest-measurement';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/**
 * La configuración viene de la base como JSON libre (p. ej. el nodo simulado
 * SIM-001 la tiene en un formato antiguo, como texto). Solo se aceptan las
 * partes con la forma esperada; el resto se ignora en vez de mostrar "NaN".
 */
export function normalizeSensorConfiguration(raw: unknown): SensorConfiguration {
  const out: SensorConfiguration = {};
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const p = r.precipitation as Record<string, unknown> | undefined;
  if (p && typeof p === 'object') {
    const ml = num(p.ml_per_tip), area = num(p.funnel_area_cm2);
    if (ml !== null && area !== null && ml > 0 && area > 0) {
      out.precipitation = { ml_per_tip: ml, funnel_area_cm2: area, pulses_per_tip: p.pulses_per_tip === 2 ? 2 : 1 };
    }
  }
  const t = r.temperature as Record<string, unknown> | undefined;
  if (t && typeof t === 'object') {
    out.temperature = {
      shielded: t.shielded === true,
      ...(typeof t.sensor === 'string' ? { sensor: t.sensor } : {}),
      ...(typeof t.shelter === 'string' ? { shelter: t.shelter } : {}),
    };
  }
  return out;
}

/** mm de lluvia por vuelco: ml / área(cm²) × 10 (1 ml = 1 cm³; 1 cm = 10 mm). */
export function mmPerTip(mlPerTip: number, areaCm2: number): number {
  return (mlPerTip / areaCm2) * 10;
}
/** Área de la boca a partir del diámetro interior (cm). */
export function areaFromDiameter(diameterCm: number): number {
  return Math.PI * (diameterCm / 2) ** 2;
}

export async function getManageableStations() {
  const { data, error } = await requireSupabase().rpc('get_manageable_stations');
  if (error) throw error;
  return data ?? [];
}
export type ManageableStation = Awaited<ReturnType<typeof getManageableStations>>[number];

const DEVICE_COLS =
  'id, device_code, name, station_id, sensor_configuration, installed_at, last_seen_at, time_quality, is_active, revoked_at, is_simulated, created_at';

/** Dispositivos de las estaciones que la persona gestiona (la RLS deja ver además los públicos: se filtran). */
export async function listManagedDevices(stationIds: string[]) {
  if (stationIds.length === 0) return [];
  const { data, error } = await requireSupabase()
    .from('devices')
    .select(DEVICE_COLS)
    .in('station_id', stationIds)
    .order('device_code');
  if (error) throw error;
  return (data ?? []).map((d) => ({ ...d, sensor_configuration: normalizeSensorConfiguration(d.sensor_configuration) }));
}
export type ManagedDevice = Awaited<ReturnType<typeof listManagedDevices>>[number];

export async function listDeviceEvents(deviceId: string, limit = 20) {
  const { data, error } = await requireSupabase()
    .from('device_events')
    .select('id, event_type, description, metadata, received_at')
    .eq('device_id', deviceId)
    .order('received_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
export type DeviceEvent = Awaited<ReturnType<typeof listDeviceEvents>>[number];

export interface DeviceInput {
  station_id: string;
  device_code: string;
  name: string;
  installed_at: string | null;
  sensor_configuration: SensorConfiguration;
}

export interface IssuedCredential {
  device_id: string;
  device_code: string;
  secret: string;
}

export async function createDevice(input: DeviceInput): Promise<IssuedCredential> {
  const { data, error } = await requireSupabase().rpc('device_create', {
    p_station_id: input.station_id,
    p_device_code: input.device_code,
    p_name: input.name,
    p_sensor_configuration: input.sensor_configuration as unknown as Json,
    p_installed_at: input.installed_at ?? undefined,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error('El servidor no devolvió la clave del dispositivo');
  return row;
}

export async function updateDevice(id: string, input: Omit<DeviceInput, 'station_id' | 'device_code'>) {
  const { error } = await requireSupabase().rpc('device_update', {
    p_device_id: id,
    p_name: input.name,
    p_sensor_configuration: input.sensor_configuration as unknown as Json,
    p_installed_at: input.installed_at ?? undefined,
  });
  if (error) throw error;
}

export async function rotateDeviceCredential(id: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('device_rotate_credential', { p_device_id: id });
  if (error) throw error;
  return data;
}

export async function revokeDevice(id: string, reason: string) {
  const { error } = await requireSupabase().rpc('device_revoke', { p_device_id: id, p_reason: reason });
  if (error) throw error;
}

/** Permiso de gestión en una asignación (solo administración; la RLS lo exige). */
export async function setAssignmentDeviceManager(assignmentId: string, canManage: boolean) {
  const { error } = await requireSupabase()
    .from('station_assignments')
    .update({ can_manage_devices: canManage })
    .eq('id', assignmentId);
  if (error) throw error;
}

export function deviceErrorMessage(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === '23505') return 'Ya existe un dispositivo con ese código. Use otro.';
  if (err?.code === '42501') return 'No tiene permiso para gestionar dispositivos de esta estación.';
  if ((err?.code === '22023' || err?.code === '23514') && err.message) return err.message;
  if (e instanceof Error && e.message) return e.message;
  return 'No fue posible completar la acción.';
}

/** Estado de contacto para mostrar (umbral: 2 intervalos horarios). */
export function contactStatus(lastSeen: string | null, now = Date.now()): 'never' | 'ok' | 'late' | 'lost' {
  if (!lastSeen) return 'never';
  const mins = (now - new Date(lastSeen).getTime()) / 60_000;
  if (mins <= 130) return 'ok';
  if (mins <= 24 * 60) return 'late';
  return 'lost';
}
