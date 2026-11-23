import { describe, expect, it } from 'vitest';
import type { Measurement, MeasurementStatus } from '@/types/domain';
import {
  chartValue,
  findOverlappingIds,
  isInvertedInterval,
  summarizePrecipitation,
} from './precipitation';

let seq = 0;
function reading(
  start: string,
  end: string,
  status: MeasurementStatus,
  value: number | null,
  extra: Partial<Measurement> = {},
): Measurement {
  return {
    id: `m${++seq}`,
    variableType: 'precipitation',
    value,
    unit: 'mm',
    status,
    measuredAt: end,
    periodStart: start,
    periodEnd: end,
    receivedAtServer: end,
    timeQuality: 'client',
    stationId: 'S1',
    source: 'simulated',
    deviceCode: null,
    precipitationForm: 'rain',
    estimatedMinValue: null,
    validationStatus: 'validated',
    notes: null,
    ...extra,
  };
}

const D = (day: number) => `2026-11-${String(day).padStart(2, '0')}T11:00:00.000Z`;
const range = (from: number, to: number) => [new Date(D(from)), new Date(D(to))] as const;

describe('estados de medición', () => {
  it('0 mm se almacena y suma como cero exacto', () => {
    const s = summarizePrecipitation([reading(D(1), D(2), 'zero', 0)], 'S1', ...range(1, 2));
    expect(s.totalMm).toBe(0);
    expect(s.countedReadings).toBe(1);
    expect(s.isComplete).toBe(true);
  });

  it('traza no se convierte en 0 mm ni en número', () => {
    const m = reading(D(1), D(2), 'trace', null);
    expect(chartValue(m)).toBeNull();
    const s = summarizePrecipitation([m], 'S1', ...range(1, 2));
    expect(s.traceCount).toBe(1);
    expect(s.countedReadings).toBe(0);
  });

  it('no medido no se convierte en 0 mm y deja el total incompleto', () => {
    const m = reading(D(1), D(2), 'not_measured', null);
    expect(chartValue(m)).toBeNull();
    const s = summarizePrecipitation([m], 'S1', ...range(1, 2));
    expect(s.missingCount).toBe(1);
    expect(s.isComplete).toBe(false);
  });

  it('nieve sin equivalente medido no inventa milímetros', () => {
    const s = summarizePrecipitation([reading(D(1), D(2), 'snow', null)], 'S1', ...range(1, 2));
    expect(s.totalMm).toBe(0);
    expect(s.snowCount).toBe(1);
    expect(s.isComplete).toBe(false);
  });

  it('rebalse se informa como límite inferior, no como valor exacto', () => {
    const s = summarizePrecipitation(
      [
        reading(D(1), D(2), 'quantified', 10),
        reading(D(2), D(3), 'overflow', null, { estimatedMinValue: 50 }),
      ],
      'S1',
      ...range(1, 3),
    );
    expect(s.totalMm).toBe(60);
    expect(s.isLowerBound).toBe(true);
    expect(s.isComplete).toBe(false);
  });
});

describe('intervalos', () => {
  it('rechaza intervalos invertidos', () => {
    expect(isInvertedInterval({ periodStart: D(3), periodEnd: D(2) })).toBe(true);
    expect(isInvertedInterval({ periodStart: D(2), periodEnd: D(2) })).toBe(true);
    expect(isInvertedInterval({ periodStart: D(2), periodEnd: D(3) })).toBe(false);
  });

  it('identifica períodos superpuestos y no los suma', () => {
    const a = reading(D(1), D(3), 'quantified', 20);
    const b = reading(D(2), D(4), 'quantified', 15);
    const c = reading(D(4), D(5), 'quantified', 5);
    expect(findOverlappingIds([a, b, c])).toEqual(new Set([a.id, b.id]));
    const s = summarizePrecipitation([a, b, c], 'S1', ...range(1, 5));
    expect(s.totalMm).toBe(5);
    expect(s.overlappingCount).toBe(2);
    expect(s.isComplete).toBe(false);
  });

  it('las sumas no duplican intervalos contiguos', () => {
    const s = summarizePrecipitation(
      [reading(D(1), D(2), 'quantified', 12.5), reading(D(2), D(3), 'quantified', 3.1)],
      'S1',
      ...range(1, 3),
    );
    expect(s.totalMm).toBe(15.6);
    expect(s.overlappingCount).toBe(0);
  });

  it('no reparte intervalos que cruzan el borde del rango', () => {
    const cross = reading(D(1), D(3), 'quantified', 30);
    const s = summarizePrecipitation([cross], 'S1', ...range(2, 3));
    expect(s.totalMm).toBe(0);
    expect(s.partialIntervals).toHaveLength(1);
  });

  it('detecta huecos (posibles vaciados no registrados)', () => {
    const s = summarizePrecipitation(
      [reading(D(1), D(2), 'zero', 0), reading(D(3), D(4), 'zero', 0)],
      'S1',
      ...range(1, 4),
    );
    expect(s.gapHours).toBe(24);
    expect(s.isComplete).toBe(false);
  });

  it('no mezcla estaciones', () => {
    const s = summarizePrecipitation(
      [reading(D(1), D(2), 'quantified', 10, { stationId: 'S2' })],
      'S1',
      ...range(1, 2),
    );
    expect(s.totalMm).toBe(0);
    expect(s.countedReadings).toBe(0);
  });

  it('excluye lecturas rechazadas', () => {
    const s = summarizePrecipitation(
      [reading(D(1), D(2), 'quantified', 10, { validationStatus: 'rejected' })],
      'S1',
      ...range(1, 2),
    );
    expect(s.totalMm).toBe(0);
  });
});
