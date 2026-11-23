import { describe, expect, it } from 'vitest';
import type { Measurement, MeasurementSource } from '@/types/domain';
import {
  applyFilters,
  DEFAULT_FILTERS,
  defaultSourceFor,
  mapMeasurement,
  matchesSource,
  withoutSimulatedIfReal,
} from './repository';

const m = (source: MeasurementSource, measuredAt = new Date().toISOString()) =>
  ({ id: Math.random().toString(), source, measuredAt, periodEnd: null, stationId: 's', variableType: 'temperature' }) as Measurement;

describe('mapeo de filas de Supabase', () => {
  it('convierte numeric a number, conserva null y resuelve el código del dispositivo', () => {
    const row = {
      id: '1', variable_type: 'precipitation', value: '12.50' as unknown as number, unit: 'mm', measurement_status: 'quantified',
      measured_at: 'a', period_start: 'b', period_end: 'c', received_at_server: 'd', time_quality: 'ntp', station_id: 's',
      source: 'automatic', device_id: 'dev', precipitation_form: 'rain', estimated_min_value: null, validation_status: 'validated', notes: null,
    } as const;
    const out = mapMeasurement(row, new Map([['dev', 'ESP32-001']]));
    expect(out.value).toBe(12.5);
    expect(out.estimatedMinValue).toBeNull();
    expect(out.deviceCode).toBe('ESP32-001');
    expect(out.status).toBe('quantified');
  });
  it('un estado sin valor sigue sin valor (no se convierte en 0)', () => {
    const out = mapMeasurement(
      { id: '1', variable_type: 'precipitation', value: null, unit: 'mm', measurement_status: 'trace', measured_at: 'a', period_start: 'b', period_end: 'c', received_at_server: 'd', time_quality: 'client', station_id: 's', source: 'community', device_id: null, precipitation_form: 'drizzle', estimated_min_value: null, validation_status: 'pending_review', notes: null },
      new Map(),
    );
    expect(out.value).toBeNull();
  });
});

describe('separación de datos simulados y reales', () => {
  it('filtro "real" excluye simulados', () => {
    expect(matchesSource('simulated', 'real')).toBe(false);
    expect(matchesSource('community', 'real')).toBe(true);
    expect(matchesSource('automatic', 'real')).toBe(true);
  });
  it('si hay datos reales, el origen por defecto los separa de los simulados', () => {
    expect(defaultSourceFor({ hasReal: true })).toBe('real');
    expect(defaultSourceFor({ hasReal: false })).toBe('all');
  });
  it('los gráficos nunca mezclan: con reales presentes se descartan simulados', () => {
    const r = withoutSimulatedIfReal([m('simulated'), m('community'), m('simulated')]);
    expect(r.items.map((x) => x.source)).toEqual(['community']);
    expect(r.droppedSimulated).toBe(2);
    expect(withoutSimulatedIfReal([m('simulated')]).items).toHaveLength(1);
  });
  it('applyFilters respeta período y origen', () => {
    const old = m('community', new Date(Date.now() - 10 * 86_400_000).toISOString());
    const list = [old, m('community'), m('simulated')];
    expect(applyFilters(list, { ...DEFAULT_FILTERS, days: 7, source: 'real' })).toHaveLength(1);
    expect(applyFilters(list, { ...DEFAULT_FILTERS, days: 30, source: 'all' })).toHaveLength(3);
  });
});
