import { z } from 'zod';
import type { TablesInsert } from '@/types/database.types';
import { APP_TIMEZONE } from '@/constants/app';
import { chileInputToUtc } from '@/utils/datetime';
import { parseDecimalCL } from '@/utils/number';

/** Condición del sensor (PROMPT §7, §12): no mezclar aire con sensor al sol. */
export const SENSOR_CONDITIONS = {
  abrigo: 'En abrigo meteorológico ventilado',
  sombra: 'A la sombra, sin abrigo',
  sol: 'Expuesto al sol directo',
  desconocido: 'No sé / otra condición',
} as const;
export type SensorCondition = keyof typeof SENSOR_CONDITIONS;

export interface TemperatureFormValues {
  stationId: string;
  measuredAt: string;
  value: string;
  instrumentType: string;
  sensorCondition: SensorCondition | '';
  notes: string;
}

export function makeTemperatureSchema(limits: { futureToleranceMin: number; now: Date }) {
  return z
    .object({
      stationId: z.string().uuid('Seleccione una estación'),
      measuredAt: z.string(),
      value: z.string(),
      instrumentType: z.string().trim().max(120),
      sensorCondition: z.enum(['abrigo', 'sombra', 'sol', 'desconocido', '']),
      notes: z.string().max(2000),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      const at = chileInputToUtc(v.measuredAt);
      if (!at) issue('measuredAt', 'Indique la fecha y hora de la medición');
      else if (at.getTime() > limits.now.getTime() + limits.futureToleranceMin * 60_000)
        issue('measuredAt', 'La hora está en el futuro');
      const n = parseDecimalCL(v.value);
      if (v.value.trim() === '') issue('value', 'Ingrese la temperatura');
      else if (n === null) issue('value', 'Use solo números, con coma decimal (ej.: 11,8 o -2,5)');
      else if (n < -60 || n > 60) issue('value', 'Valor fuera de un rango físicamente posible');
      if (!(v.sensorCondition in SENSOR_CONDITIONS)) issue('sensorCondition', 'Indique dónde está el termómetro');
    });
}

export function temperatureWarnings(v: TemperatureFormValues, range: { min: number; max: number }): string[] {
  const w: string[] = [];
  const n = parseDecimalCL(v.value);
  if (n !== null && (n < range.min || n > range.max))
    w.push(`El valor está fuera del rango habitual (${range.min} a ${range.max} °C). Se guardará marcado para revisión.`);
  if (v.sensorCondition === 'sol')
    w.push('Un termómetro al sol no mide la temperatura del aire. El registro quedará identificado con esa condición.');
  return w;
}

export function buildTemperatureRow(
  v: TemperatureFormValues,
  opts: { externalId: string; now: Date },
): TablesInsert<'measurements'> {
  return {
    variable_type: 'temperature',
    unit: '°C',
    measurement_status: 'quantified',
    value: parseDecimalCL(v.value),
    measured_at: chileInputToUtc(v.measuredAt)!.toISOString(),
    entered_at_client: opts.now.toISOString(),
    timezone: APP_TIMEZONE,
    time_quality: 'client',
    station_id: v.stationId,
    external_id: opts.externalId,
    instrument_type: v.instrumentType.trim() || null,
    sensor_conditions: v.sensorCondition ? SENSOR_CONDITIONS[v.sensorCondition] : null,
    notes: v.notes.trim() || null,
    source: 'community',
  };
}
