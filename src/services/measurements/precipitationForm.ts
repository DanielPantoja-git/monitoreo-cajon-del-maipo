import { z } from 'zod';
import type { TablesInsert } from '@/types/database.types';
import type { MeasurementStatus, PrecipitationForm } from '@/types/domain';
import { APP_TIMEZONE } from '@/constants/app';
import { chileInputToUtc } from '@/utils/datetime';
import { isWithinRange, parseDecimalCL } from '@/utils/number';

/**
 * Formulario de precipitación (PROMPT §6, §7). Reglas por estado, iguales a
 * las de la base de datos, para avisar al observador ANTES de enviar.
 */

export const PRECIP_STATUS_ORDER: MeasurementStatus[] = [
  'quantified', 'zero', 'trace', 'snow', 'overflow', 'not_measured', 'instrument_unavailable', 'doubtful',
];

export interface PrecipitationFormValues {
  stationId: string;
  periodStart: string; // datetime-local, hora de Chile
  periodEnd: string;
  readingAt: string;
  status: MeasurementStatus;
  value: string; // texto: admite coma decimal
  confirmedChecked: boolean; // obligatorio para 0 mm
  precipitationForm: PrecipitationForm | '';
  snowMelted: boolean;
  snowMeltMethod: string;
  estimatedMin: string;
  notes: string;
}

export interface PrecipitationLimits {
  maxMm: number;
  futureToleranceMin: number;
  now: Date;
}

const NOTES_REQUIRED: MeasurementStatus[] = ['instrument_unavailable', 'doubtful'];

export function makePrecipitationSchema(limits: PrecipitationLimits) {
  return z
    .object({
      stationId: z.string().uuid('Seleccione una estación'),
      periodStart: z.string(),
      periodEnd: z.string(),
      readingAt: z.string(),
      status: z.enum(PRECIP_STATUS_ORDER as [MeasurementStatus, ...MeasurementStatus[]]),
      value: z.string(),
      confirmedChecked: z.boolean(),
      precipitationForm: z.enum(['rain', 'drizzle', 'snow', 'hail', 'mixed', 'unknown', '']),
      snowMelted: z.boolean(),
      snowMeltMethod: z.string(),
      estimatedMin: z.string(),
      notes: z.string().max(2000, 'Máximo 2000 caracteres'),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      const start = chileInputToUtc(v.periodStart);
      const end = chileInputToUtc(v.periodEnd);
      const reading = chileInputToUtc(v.readingAt);
      if (!start) issue('periodStart', 'Indique el inicio del período');
      if (!end) issue('periodEnd', 'Indique el fin del período');
      if (!reading) issue('readingAt', 'Indique la hora de lectura');
      if (start && end && start >= end) issue('periodEnd', 'El fin debe ser posterior al inicio');
      if (start && end && end.getTime() - start.getTime() > 45 * 86_400_000)
        issue('periodStart', 'El período no puede superar 45 días');
      if (end && reading && reading < end) issue('readingAt', 'La lectura no puede ser anterior al fin del período');
      if (reading && reading.getTime() > limits.now.getTime() + limits.futureToleranceMin * 60_000)
        issue('readingAt', 'La hora de lectura está en el futuro');

      switch (v.status) {
        case 'quantified': {
          const n = parseDecimalCL(v.value);
          if (v.value.trim() === '') issue('value', 'Ingrese los milímetros medidos');
          else if (n === null) issue('value', 'Use solo números, con coma decimal (ej.: 12,5)');
          else if (n <= 0) issue('value', 'Si no hubo precipitación, elija "Sin precipitación (0 mm)"');
          break;
        }
        case 'zero':
          if (!v.confirmedChecked) issue('confirmedChecked', 'Confirme que revisó el instrumento');
          break;
        case 'snow':
          if (v.snowMelted) {
            const n = parseDecimalCL(v.value);
            if (n === null || n < 0) issue('value', 'Ingrese el equivalente en agua (mm) medido tras la fusión');
            if (v.snowMeltMethod.trim().length < 5) issue('snowMeltMethod', 'Describa cómo realizó la fusión y la medición');
          }
          break;
        case 'overflow':
          if (v.estimatedMin.trim() !== '') {
            const n = parseDecimalCL(v.estimatedMin);
            if (n === null || n < 0) issue('estimatedMin', 'Use solo números, con coma decimal');
          }
          break;
        default:
          break;
      }
      if (NOTES_REQUIRED.includes(v.status) && v.notes.trim().length < 3)
        issue('notes', 'Describa brevemente la situación');
    });
}

/** Advertencias no bloqueantes (el servidor marcará para revisión). */
export function precipitationWarnings(v: PrecipitationFormValues, limits: PrecipitationLimits): string[] {
  const w: string[] = [];
  const n = parseDecimalCL(v.value);
  if (v.status === 'quantified' && n !== null && !isWithinRange(n, 0, limits.maxMm))
    w.push(`El valor supera el máximo habitual (${limits.maxMm} mm). Se guardará marcado para revisión. Verifique la lectura.`);
  const start = chileInputToUtc(v.periodStart);
  const end = chileInputToUtc(v.periodEnd);
  if (start && end) {
    const h = (end.getTime() - start.getTime()) / 3_600_000;
    if (h < 20 || h > 28) w.push(`El período cubre ${Math.round(h)} horas (lo habitual son 24). Verifique las fechas.`);
  }
  return w;
}

/** Convierte el formulario validado en la fila a insertar. El autor lo fija el servidor. */
export function buildPrecipitationRow(
  v: PrecipitationFormValues,
  opts: { externalId: string; now: Date; photoPath?: string | null },
): TablesInsert<'measurements'> {
  const num = (s: string) => parseDecimalCL(s);
  let value: number | null = null;
  let estimatedMin: number | null = null;
  let meltMethod: string | null = null;
  let form = (v.precipitationForm || null) as PrecipitationForm | null;

  switch (v.status) {
    case 'quantified':
      value = num(v.value);
      break;
    case 'zero':
      value = 0;
      form = null;
      break;
    case 'snow':
      form = 'snow';
      if (v.snowMelted) {
        value = num(v.value);
        meltMethod = v.snowMeltMethod.trim();
      }
      break;
    case 'overflow':
      estimatedMin = v.estimatedMin.trim() === '' ? null : num(v.estimatedMin);
      break;
    default:
      // trace, not_measured, instrument_unavailable, doubtful: NUNCA un número.
      if (v.status !== 'trace') form = null;
      break;
  }

  return {
    variable_type: 'precipitation',
    unit: 'mm',
    measurement_status: v.status,
    value,
    period_start: chileInputToUtc(v.periodStart)!.toISOString(),
    period_end: chileInputToUtc(v.periodEnd)!.toISOString(),
    measured_at: chileInputToUtc(v.readingAt)!.toISOString(),
    entered_at_client: opts.now.toISOString(),
    timezone: APP_TIMEZONE,
    time_quality: 'client',
    station_id: v.stationId,
    external_id: opts.externalId,
    precipitation_form: form,
    estimated_min_value: estimatedMin,
    snow_melt_method: meltMethod,
    notes: v.notes.trim() || null,
    photo_path: opts.photoPath ?? null,
    // source/observer_id NO se envían: los fija el servidor.
    source: 'community',
  };
}
