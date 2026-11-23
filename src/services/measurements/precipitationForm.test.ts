import { describe, expect, it } from 'vitest';
import {
  buildPrecipitationRow,
  makePrecipitationSchema,
  precipitationWarnings,
  type PrecipitationFormValues,
} from './precipitationForm';

const now = new Date('2026-11-23T12:00:00Z'); // 09:00 en Chile
const limits = { maxMm: 300, futureToleranceMin: 10, now };
const schema = makePrecipitationSchema(limits);
const STATION = '3f2b8c1e-1d2a-4b3c-9d4e-5f6a7b8c9d0e';

const base: PrecipitationFormValues = {
  stationId: STATION,
  periodStart: '2026-11-22T08:00',
  periodEnd: '2026-11-23T08:00',
  readingAt: '2026-11-23T08:05',
  status: 'quantified',
  value: '12,5',
  confirmedChecked: false,
  precipitationForm: 'rain',
  snowMelted: false,
  snowMeltMethod: '',
  estimatedMin: '',
  notes: '',
};
const ok = (v: Partial<PrecipitationFormValues>) => schema.safeParse({ ...base, ...v });
const errs = (v: Partial<PrecipitationFormValues>) => {
  const r = ok(v);
  return r.success ? [] : r.error.issues.map((i) => i.path[0]);
};
const row = (v: Partial<PrecipitationFormValues>) =>
  buildPrecipitationRow({ ...base, ...v }, { externalId: 'x', now });

describe('formulario de precipitación', () => {
  it('12,5 se guarda como 12.5 (no 125)', () => {
    expect(ok({}).success).toBe(true);
    expect(row({}).value).toBe(12.5);
  });

  it('el período se guarda en UTC desde hora de Chile', () => {
    const r = row({});
    expect(r.period_start).toBe('2026-11-22T11:00:00.000Z');
    expect(r.period_end).toBe('2026-11-23T11:00:00.000Z');
    expect(r.measured_at).toBe('2026-11-23T11:05:00.000Z');
  });

  it('0 mm exige confirmar que se revisó el instrumento y guarda 0 exacto', () => {
    expect(errs({ status: 'zero', value: '' })).toContain('confirmedChecked');
    expect(ok({ status: 'zero', value: '', confirmedChecked: true }).success).toBe(true);
    expect(row({ status: 'zero', value: '7' }).value).toBe(0);
  });

  it('cuantificada con 0 pide usar el estado "0 mm"', () => {
    expect(errs({ value: '0' })).toContain('value');
  });

  it('traza NO exige número y NUNCA se guarda como 0', () => {
    expect(ok({ status: 'trace', value: '' }).success).toBe(true);
    expect(row({ status: 'trace', value: '0' }).value).toBeNull();
  });

  it('no medido NO se convierte en 0', () => {
    expect(ok({ status: 'not_measured', value: '' }).success).toBe(true);
    const r = row({ status: 'not_measured', value: '5' });
    expect(r.value).toBeNull();
    expect(r.precipitation_form).toBeNull();
  });

  it('nieve sin fusión documentada NO inventa milímetros', () => {
    const r = row({ status: 'snow', value: '15' });
    expect(r.value).toBeNull();
    expect(r.precipitation_form).toBe('snow');
  });

  it('nieve con fusión exige equivalente y método', () => {
    expect(errs({ status: 'snow', snowMelted: true, value: '', snowMeltMethod: '' })).toEqual(
      expect.arrayContaining(['value', 'snowMeltMethod']),
    );
    const r = row({ status: 'snow', snowMelted: true, value: '4,2', snowMeltMethod: 'Fusión a temperatura ambiente y probeta' });
    expect(r.value).toBe(4.2);
    expect(r.snow_melt_method).toMatch(/probeta/);
  });

  it('rebalse NUNCA se guarda como valor exacto; el mínimo es opcional', () => {
    expect(ok({ status: 'overflow', value: '' }).success).toBe(true);
    const r = row({ status: 'overflow', value: '100', estimatedMin: '100' });
    expect(r.value).toBeNull();
    expect(r.estimated_min_value).toBe(100);
  });

  it('dudosa e instrumento no disponible exigen una nota', () => {
    expect(errs({ status: 'doubtful', value: '' })).toContain('notes');
    expect(errs({ status: 'instrument_unavailable', value: '' })).toContain('notes');
    expect(ok({ status: 'doubtful', value: '', notes: 'Agua turbia, escala ilegible' }).success).toBe(true);
  });

  it('período invertido, lectura antes del fin y lectura futura se rechazan', () => {
    expect(errs({ periodStart: '2026-11-23T08:00', periodEnd: '2026-11-22T08:00' })).toContain('periodEnd');
    expect(errs({ readingAt: '2026-11-23T07:00' })).toContain('readingAt');
    expect(errs({ readingAt: '2026-11-23T12:00' })).toContain('readingAt');
  });

  it('valores no numéricos o negativos se rechazan', () => {
    expect(errs({ value: 'doce' })).toContain('value');
    expect(errs({ value: '-3' })).toContain('value');
    expect(errs({ value: '1.250,5' })).toContain('value');
  });

  it('advierte (sin bloquear) valores sobre el máximo y períodos inusuales', () => {
    expect(precipitationWarnings({ ...base, value: '450' }, limits).join()).toMatch(/máximo/);
    expect(precipitationWarnings({ ...base, periodStart: '2026-11-21T08:00' }, limits).join()).toMatch(/48 horas/);
    expect(precipitationWarnings(base, limits)).toEqual([]);
  });

  it('no envía autor ni estado de validación (los fija el servidor)', () => {
    const r = row({}) as Record<string, unknown>;
    expect(r.observer_id).toBeUndefined();
    expect(r.validation_status).toBeUndefined();
    expect(r.received_at_server).toBeUndefined();
  });
});
