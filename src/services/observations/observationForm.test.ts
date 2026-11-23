import { describe, expect, it } from 'vitest';
import { buildObservationRow, makeObservationSchema, type ObservationFormValues } from './observationForm';

const now = new Date('2026-11-23T12:00:00Z');
const schema = makeObservationSchema({ futureToleranceMin: 10, now });
const base: ObservationFormValues = {
  category: 'rockfall',
  description: 'Rocas sueltas en la berma del camino',
  observedAt: '2026-11-23T07:30',
  stationId: '',
  sector: 'El Manzano',
  locationNote: '',
};

describe('formulario de observación', () => {
  it('válido con sector y sin estación', () => {
    expect(schema.safeParse(base).success).toBe(true);
    const r = buildObservationRow(base, { externalId: 'x', now });
    expect(r.sector).toBe('El Manzano');
    expect(r.station_id).toBeNull();
  });
  it('exige sector si no hay estación', () => {
    expect(schema.safeParse({ ...base, sector: '' }).success).toBe(false);
  });
  it('exige descripción mínima y categoría', () => {
    expect(schema.safeParse({ ...base, description: 'rocas' }).success).toBe(false);
    expect(schema.safeParse({ ...base, category: '' }).success).toBe(false);
  });
  it('no envía estado de moderación ni autor (los fija el servidor)', () => {
    const r = buildObservationRow(base, { externalId: 'x', now }) as Record<string, unknown>;
    expect(r.moderation_status).toBeUndefined();
    expect(r.observer_id).toBeUndefined();
  });
});

describe('sincronía de categorías', () => {
  it('el esquema acepta exactamente las categorías definidas', async () => {
    const { OBSERVATION_CATEGORIES } = await import('./observationForm');
    for (const c of OBSERVATION_CATEGORIES) expect(schema.safeParse({ ...base, category: c }).success).toBe(true);
    expect(schema.safeParse({ ...base, category: 'inventada' }).success).toBe(false);
  });
});
