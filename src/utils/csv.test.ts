import { describe, expect, it } from 'vitest';
import { toCsv } from './csv';

describe('toCsv', () => {
  it('usa ; y escapa comillas, separadores y saltos de línea', () => {
    expect(toCsv(['a', 'b'], [['12,5', 'x;y'], [null, 'di "hola"\n']])).toBe(
      'a;b\r\n12,5;"x;y"\r\n;"di ""hola""\n"',
    );
  });
});
