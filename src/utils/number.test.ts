import { describe, expect, it } from 'vitest';
import { formatDecimalCL, isWithinRange, parseDecimalCL } from './number';

describe('parseDecimalCL', () => {
  it.each([
    ['12,5', 12.5],
    ['0,8', 0.8],
    ['23,4', 23.4],
    ['12.5', 12.5],
    ['  7 ', 7],
    ['0', 0],
    ['-3,2', -3.2],
  ])('"%s" → %d', (input, expected) => {
    expect(parseDecimalCL(input)).toBe(expected);
  });

  it('nunca convierte 12,5 en 125', () => {
    expect(parseDecimalCL('12,5')).not.toBe(125);
  });

  it.each(['', ' ', 'abc', '1,2,3', '1.250,5', '12,', ',5', '1 2', '12mm', 'NaN'])(
    'rechaza "%s"',
    (input) => {
      expect(parseDecimalCL(input)).toBeNull();
    },
  );
});

describe('isWithinRange', () => {
  it('detecta negativos y valores fuera de rango', () => {
    expect(isWithinRange(-0.1, 0, 300)).toBe(false);
    expect(isWithinRange(301, 0, 300)).toBe(false);
    expect(isWithinRange(0, 0, 300)).toBe(true);
  });
});

describe('formatDecimalCL', () => {
  it('usa coma decimal', () => {
    expect(formatDecimalCL(12.5)).toBe('12,5');
  });
});
