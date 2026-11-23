import { addDays, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { APP_TIMEZONE } from '@/constants/app';

/**
 * Todas las fechas se almacenan en UTC (ISO 8601) y se muestran en
 * America/Santiago. Nunca se suman/restan horas manualmente: los cambios de
 * horario de verano/invierno los resuelve la base de datos de zonas horarias.
 */

export function formatChile(iso: string | Date, pattern = 'dd/MM/yyyy HH:mm'): string {
  return formatInTimeZone(iso, APP_TIMEZONE, pattern, { locale: es });
}

/** Convierte fecha + hora civil de Chile ("2026-11-23", "08:00") a un instante UTC. */
export function chileLocalToUtc(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time}:00`, APP_TIMEZONE);
}

/** Fecha civil (yyyy-MM-dd) en Chile para un instante dado. */
export function chileDateOf(instant: Date): string {
  return formatInTimeZone(instant, APP_TIMEZONE, 'yyyy-MM-dd');
}

/** Suma días a una fecha civil (sin pasar por horas, inmune a DST). */
export function addCivilDays(date: string, days: number): string {
  return format(addDays(parseISO(date), days), 'yyyy-MM-dd');
}

/** Describe un intervalo de acumulación de forma legible. */
export function formatInterval(startIso: string, endIso: string): string {
  return `${formatChile(startIso, 'dd/MM HH:mm')} → ${formatChile(endIso, 'dd/MM HH:mm')}`;
}

export function hoursBetween(fromIso: string, toIso: string): number {
  return (new Date(toIso).getTime() - new Date(fromIso).getTime()) / 3_600_000;
}

export function describeDelay(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} días`;
}

/**
 * Valor de <input type="datetime-local"> ("2026-11-23T08:00") interpretado
 * SIEMPRE como hora de Chile, aunque el teléfono tenga otra zona configurada.
 */
export function chileInputToUtc(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = fromZonedTime(`${value}:00`, APP_TIMEZONE);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Instante → valor para <input type="datetime-local"> en hora de Chile. */
export function utcToChileInput(instant: Date | string): string {
  return formatInTimeZone(instant, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm");
}
