import type { Measurement } from '@/types/domain';

/**
 * Criterio de agregación de precipitación (PROMPT §6.5–6.6). Documentado en
 * docs/ARCHITECTURE.md §6 y docs/PRECIPITATION_PROTOCOL.md (Fase 4).
 *
 * 1. Cada lectura manual es un ACUMULADO entre periodStart y periodEnd.
 * 2. Una lectura se suma a un rango de consulta solo si su intervalo está
 *    completamente contenido en él. Si lo cruza, se informa aparte como
 *    "intervalo parcial" y NO se reparte artificialmente.
 * 3. Solo suman `quantified` y `zero`. Traza, nieve sin equivalente medido,
 *    no medido, sin instrumento y dudosa NUNCA se convierten en números.
 * 4. Rebalse: si existe `estimatedMinValue`, el total pasa a ser un límite
 *    inferior ("≥"). Si no existe, el total queda incompleto.
 * 5. Lecturas superpuestas en una misma estación se excluyen del total y se
 *    marcan para revisión, para no contar dos veces la misma lluvia.
 * 6. Lecturas rechazadas o marcadas no se suman.
 * 7. Nunca se suman estaciones distintas entre sí.
 */

type Precip = Measurement & { periodStart: string; periodEnd: string };

function hasPeriod(m: Measurement): m is Precip {
  return m.variableType === 'precipitation' && m.periodStart !== null && m.periodEnd !== null;
}

const t = (iso: string) => new Date(iso).getTime();

/** Ids de lecturas cuyo intervalo se superpone con otra de la misma estación. */
export function findOverlappingIds(measurements: readonly Measurement[]): Set<string> {
  const overlapping = new Set<string>();
  const byStation = new Map<string, Precip[]>();
  for (const m of measurements) {
    if (!hasPeriod(m) || m.validationStatus === 'rejected') continue;
    const list = byStation.get(m.stationId) ?? [];
    list.push(m);
    byStation.set(m.stationId, list);
  }
  for (const list of byStation.values()) {
    list.sort((a, b) => t(a.periodStart) - t(b.periodStart));
    let maxEnd = -Infinity;
    let maxEndOwner: Precip | null = null;
    for (const m of list) {
      if (t(m.periodStart) < maxEnd && maxEndOwner) {
        overlapping.add(m.id);
        overlapping.add(maxEndOwner.id);
      }
      if (t(m.periodEnd) > maxEnd) {
        maxEnd = t(m.periodEnd);
        maxEndOwner = m;
      }
    }
  }
  return overlapping;
}

/** Intervalo inválido: fin anterior o igual al inicio, o lectura antes del fin. */
export function isInvertedInterval(m: Pick<Measurement, 'periodStart' | 'periodEnd'>): boolean {
  if (!m.periodStart || !m.periodEnd) return false;
  return t(m.periodEnd) <= t(m.periodStart);
}

export interface PrecipitationSummary {
  /** Suma de lecturas exactas (+ límites inferiores si hay rebalses estimados). */
  totalMm: number;
  /** true si el total es solo un límite inferior (hay rebalses). */
  isLowerBound: boolean;
  /** true si hay huecos o estados no cuantificables en el rango. */
  isComplete: boolean;
  countedReadings: number;
  traceCount: number;
  snowCount: number;
  overflowCount: number;
  missingCount: number;
  doubtfulCount: number;
  overlappingCount: number;
  /** Lecturas que cruzan el borde del rango y no se suman. */
  partialIntervals: Measurement[];
  /** Huecos sin lectura entre intervalos consecutivos (horas totales). */
  gapHours: number;
  /** Fin del último intervalo leído en el rango (el resto está "en curso"). */
  lastPeriodEnd: string | null;
}

export function summarizePrecipitation(
  measurements: readonly Measurement[],
  stationId: string,
  rangeStart: Date,
  rangeEnd: Date,
): PrecipitationSummary {
  const all = measurements.filter(
    (m): m is Precip => hasPeriod(m) && m.stationId === stationId,
  );
  const overlapping = findOverlappingIds(all);
  const rs = rangeStart.getTime();
  const re = rangeEnd.getTime();

  const summary: PrecipitationSummary = {
    totalMm: 0,
    isLowerBound: false,
    isComplete: true,
    countedReadings: 0,
    traceCount: 0,
    snowCount: 0,
    overflowCount: 0,
    missingCount: 0,
    doubtfulCount: 0,
    overlappingCount: 0,
    partialIntervals: [],
    gapHours: 0,
    lastPeriodEnd: null,
  };

  const inside: Precip[] = [];
  for (const m of all) {
    const s = t(m.periodStart);
    const e = t(m.periodEnd);
    if (e <= rs || s >= re) continue;
    if (s < rs || e > re) {
      summary.partialIntervals.push(m);
      continue;
    }
    inside.push(m);
  }

  for (const m of inside) {
    if (m.validationStatus === 'rejected' || m.validationStatus === 'flagged') {
      summary.isComplete = false;
      continue;
    }
    if (overlapping.has(m.id)) {
      summary.overlappingCount++;
      summary.isComplete = false;
      continue;
    }
    switch (m.status) {
      case 'quantified':
      case 'zero':
        summary.totalMm += m.value ?? 0;
        summary.countedReadings++;
        break;
      case 'trace':
        summary.traceCount++;
        break;
      case 'snow':
        summary.snowCount++;
        // Solo se suma si hubo fusión documentada y se registró su equivalente.
        if (m.value !== null) {
          summary.totalMm += m.value;
          summary.countedReadings++;
        } else {
          summary.isComplete = false;
        }
        break;
      case 'overflow':
        summary.overflowCount++;
        if (m.estimatedMinValue !== null) {
          summary.totalMm += m.estimatedMinValue;
          summary.isLowerBound = true;
        }
        summary.isComplete = false;
        break;
      case 'not_measured':
      case 'instrument_unavailable':
        summary.missingCount++;
        summary.isComplete = false;
        break;
      case 'doubtful':
        summary.doubtfulCount++;
        summary.isComplete = false;
        break;
    }
  }

  // Huecos: tiempo del rango no cubierto por ninguna lectura. Los intervalos
  // parciales cubren tiempo (no son faltantes), aunque no se sumen. El tramo
  // posterior a la última lectura es el intervalo en curso y no es un hueco.
  const covering = [...inside, ...summary.partialIntervals].sort(
    (a, b) => t(a.periodStart!) - t(b.periodStart!),
  );
  let cursor = rs;
  let gapMs = 0;
  for (const m of covering) {
    const s = t(m.periodStart!);
    if (s > cursor) gapMs += s - cursor;
    cursor = Math.max(cursor, t(m.periodEnd!));
  }
  summary.lastPeriodEnd = covering.length ? new Date(cursor).toISOString() : null;
  summary.gapHours = gapMs / 3_600_000;
  // Tolerancia de 1 h por desfases normales en la hora de lectura.
  if (summary.gapHours > 1 || covering.length === 0) summary.isComplete = false;

  summary.totalMm = Math.round(summary.totalMm * 10) / 10;
  return summary;
}

/** Valor numérico seguro para gráficos: null si el estado no es cuantificable. */
export function chartValue(m: Measurement): number | null {
  if (m.status === 'quantified' || m.status === 'zero') return m.value;
  if (m.status === 'snow' && m.value !== null) return m.value;
  return null;
}
