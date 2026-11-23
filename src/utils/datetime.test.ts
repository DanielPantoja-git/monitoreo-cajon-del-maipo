import { describe, expect, it } from 'vitest';
import { addCivilDays, chileDateOf, chileLocalToUtc, formatChile } from './datetime';

describe('zona horaria America/Santiago', () => {
  it('horario de verano (noviembre, UTC-3)', () => {
    expect(chileLocalToUtc('2026-11-23', '08:00').toISOString()).toBe('2026-11-23T11:00:00.000Z');
  });

  it('horario de invierno (julio, UTC-4)', () => {
    expect(chileLocalToUtc('2026-07-15', '08:00').toISOString()).toBe('2026-07-15T12:00:00.000Z');
  });

  it('muestra en hora de Chile un instante UTC', () => {
    expect(formatChile('2026-11-23T11:00:00.000Z', 'dd/MM/yyyy HH:mm')).toBe('23/11/2026 08:00');
  });

  it('fecha civil chilena distinta de la fecha UTC', () => {
    // 02:00 UTC del 24 = 23:00 del 23 en Chile (UTC-3)
    expect(chileDateOf(new Date('2026-11-24T02:00:00Z'))).toBe('2026-11-23');
  });

  it('suma días civiles sin depender de horas', () => {
    expect(addCivilDays('2026-09-05', 1)).toBe('2026-09-06');
    expect(addCivilDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
