import { describe, expect, it } from 'vitest';
import { buildTemperatureRow, makeTemperatureSchema, temperatureWarnings, type TemperatureFormValues } from './temperatureForm';

const now = new Date('2026-11-23T12:00:00Z');
const schema = makeTemperatureSchema({ futureToleranceMin: 10, now });
const base: TemperatureFormValues = {
  stationId: '3f2b8c1e-1d2a-4b3c-9d4e-5f6a7b8c9d0e',
  measuredAt: '2026-11-23T08:00',
  value: '11,8',
  instrumentType: 'Termómetro de máxima y mínima',
  sensorCondition: 'abrigo',
  notes: '',
};

describe('formulario de temperatura', () => {
  it('acepta coma decimal y negativos', () => {
    expect(schema.safeParse(base).success).toBe(true);
    expect(buildTemperatureRow(base, { externalId: 'x', now }).value).toBe(11.8);
    expect(buildTemperatureRow({ ...base, value: '-2,5' }, { externalId: 'x', now }).value).toBe(-2.5);
  });
  it('exige indicar la condición del sensor', () => {
    expect(schema.safeParse({ ...base, sensorCondition: '' }).success).toBe(false);
  });
  it('rechaza valores imposibles y fechas futuras', () => {
    expect(schema.safeParse({ ...base, value: '75' }).success).toBe(false);
    expect(schema.safeParse({ ...base, measuredAt: '2026-11-23T10:00' }).success).toBe(false);
  });
  it('registra la condición del sensor y advierte si está al sol', () => {
    const r = buildTemperatureRow({ ...base, sensorCondition: 'sol' }, { externalId: 'x', now });
    expect(r.sensor_conditions).toBe('Expuesto al sol directo');
    expect(temperatureWarnings({ ...base, sensorCondition: 'sol' }, { min: -30, max: 45 }).join()).toMatch(/no mide la temperatura del aire/);
  });
  it('no lleva intervalo (la temperatura es instantánea)', () => {
    const r = buildTemperatureRow(base, { externalId: 'x', now });
    expect(r.period_start).toBeUndefined();
  });
});
