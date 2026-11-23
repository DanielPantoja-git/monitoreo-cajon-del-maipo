import { describe, expect, it } from 'vitest';
import { chileInputToUtc, utcToChileInput } from './datetime';

describe('entrada de fecha/hora en hora de Chile', () => {
  it('interpreta datetime-local como hora de Chile (verano, UTC-3)', () => {
    expect(chileInputToUtc('2026-11-23T08:00')?.toISOString()).toBe('2026-11-23T11:00:00.000Z');
  });
  it('invierno (UTC-4)', () => {
    expect(chileInputToUtc('2026-06-15T08:00')?.toISOString()).toBe('2026-06-15T12:00:00.000Z');
  });
  it('ida y vuelta', () => {
    expect(utcToChileInput('2026-11-23T11:00:00.000Z')).toBe('2026-11-23T08:00');
  });
  it('rechaza formatos inválidos', () => {
    expect(chileInputToUtc('')).toBeNull();
    expect(chileInputToUtc('23/11/2026 08:00')).toBeNull();
  });
});
