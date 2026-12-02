import { parseDecimalCL } from '@/utils/number';
import { areaFromDiameter, mmPerTip, type DeviceInput, type ManagedDevice, type SensorConfiguration } from './devicesService';

/** Estado del formulario (texto tal como lo escribe la persona; decimales con coma). */
export interface DeviceFormState {
  station_id: string;
  device_code: string;
  name: string;
  installed_at: string;
  has_rain: boolean;
  ml_per_tip: string;
  funnel_mode: 'diameter' | 'area';
  funnel_value: string;
  pulses_per_tip: '1' | '2';
  has_temp: boolean;
  temp_sensor: string;
  shielded: boolean;
  shelter: string;
}

export type DeviceFormErrors = Partial<Record<keyof DeviceFormState, string>>;

const fmt = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

export function emptyDeviceForm(stationId = ''): DeviceFormState {
  return {
    station_id: stationId, device_code: '', name: '', installed_at: '',
    has_rain: true, ml_per_tip: '', funnel_mode: 'diameter', funnel_value: '', pulses_per_tip: '1',
    has_temp: false, temp_sensor: '', shielded: false, shelter: '',
  };
}

export function deviceToForm(d: ManagedDevice): DeviceFormState {
  const p = d.sensor_configuration.precipitation;
  const t = d.sensor_configuration.temperature;
  return {
    station_id: d.station_id, device_code: d.device_code, name: d.name, installed_at: d.installed_at ?? '',
    has_rain: Boolean(p), ml_per_tip: fmt(p?.ml_per_tip), funnel_mode: 'area',
    funnel_value: fmt(p?.funnel_area_cm2), pulses_per_tip: p?.pulses_per_tip === 2 ? '2' : '1',
    has_temp: Boolean(t), temp_sensor: t?.sensor ?? '', shielded: t?.shielded ?? false, shelter: t?.shelter ?? '',
  };
}

/** Área de la boca en cm² según el modo (diámetro o área), o null si no es válida. */
export function funnelArea(f: Pick<DeviceFormState, 'funnel_mode' | 'funnel_value'>): number | null {
  const v = parseDecimalCL(f.funnel_value);
  if (v === null || !(v > 0)) return null;
  return f.funnel_mode === 'diameter' ? areaFromDiameter(v) : v;
}

/** mm por vuelco para la vista previa, o null si faltan datos. */
export function previewMmPerTip(f: DeviceFormState): number | null {
  const ml = parseDecimalCL(f.ml_per_tip);
  const area = funnelArea(f);
  return ml !== null && ml > 0 && area !== null ? mmPerTip(ml, area) : null;
}

/** Valida igual que el servidor (rangos de validate_sensor_configuration). */
export function validateDeviceForm(f: DeviceFormState, { isNew }: { isNew: boolean }):
  { input: DeviceInput; errors: null } | { input: null; errors: DeviceFormErrors } {
  const e: DeviceFormErrors = {};
  const code = f.device_code.trim().toUpperCase();
  if (isNew) {
    if (!f.station_id) e.station_id = 'Elija la estación';
    if (!/^[A-Z0-9-]{3,32}$/.test(code)) e.device_code = 'De 3 a 32 caracteres: letras, números y guion (ej.: SGB-01)';
  }
  if (f.name.trim().length < 2 || f.name.trim().length > 120) e.name = 'Escriba un nombre (2 a 120 caracteres)';
  if (f.installed_at && !/^\d{4}-\d{2}-\d{2}$/.test(f.installed_at)) e.installed_at = 'Fecha inválida';

  const cfg: SensorConfiguration = {};
  if (f.has_rain) {
    const ml = parseDecimalCL(f.ml_per_tip);
    const area = funnelArea(f);
    if (ml === null || ml < 0.5 || ml > 100) e.ml_per_tip = 'Entre 0,5 y 100 ml';
    if (area === null || area < 10 || area > 2000) {
      e.funnel_value = f.funnel_mode === 'diameter' ? 'Diámetro entre 3,6 y 50 cm' : 'Área entre 10 y 2000 cm²';
    }
    if (ml !== null && area !== null) {
      cfg.precipitation = { ml_per_tip: ml, funnel_area_cm2: Math.round(area * 100) / 100, pulses_per_tip: f.pulses_per_tip === '2' ? 2 : 1 };
    }
  }
  if (f.has_temp) {
    cfg.temperature = {
      shielded: f.shielded,
      ...(f.temp_sensor.trim() ? { sensor: f.temp_sensor.trim().slice(0, 80) } : {}),
      ...(f.shelter.trim() ? { shelter: f.shelter.trim().slice(0, 200) } : {}),
    };
    if (f.shielded && !f.shelter.trim()) e.shelter = 'Describa el abrigo (por ejemplo: abrigo de platos, ventilado)';
  }
  if (!f.has_rain && !f.has_temp) e.has_rain = 'El dispositivo debe tener al menos un sensor';

  if (Object.keys(e).length) return { input: null, errors: e };
  return {
    errors: null,
    input: { station_id: f.station_id, device_code: code, name: f.name.trim(), installed_at: f.installed_at || null, sensor_configuration: cfg },
  };
}
