/**
 * Parseo de decimales en formato chileno (PROMPT §7).
 *
 * Política:
 *  - Se acepta coma como separador decimal ("12,5"), y también punto ("12.5")
 *    porque muchos teclados móviles solo ofrecen punto.
 *  - Se admite UN solo separador. "1.250,5" o "1,2,3" se rechazan: en estas
 *    variables no existen valores que requieran separador de miles, y aceptar
 *    ambos crearía ambigüedad (12,5 → 125).
 *  - Se rechazan letras, espacios internos y cadenas vacías.
 *  - El rango (negativos, máximos) se valida aparte con `isWithinRange`.
 */
const DECIMAL_PATTERN = /^([+-])?(\d+)(?:[.,](\d+))?$/;

export function parseDecimalCL(input: string): number | null {
  const trimmed = input.trim();
  const match = DECIMAL_PATTERN.exec(trimmed);
  if (!match) return null;
  const [, sign = '', intPart, fracPart] = match;
  const normalized = `${sign}${intPart}${fracPart !== undefined ? `.${fracPart}` : ''}`;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function isWithinRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

const formatters = new Map<number, Intl.NumberFormat>();

/** Formatea con coma decimal chilena: 12.5 → "12,5". */
export function formatDecimalCL(value: number, fractionDigits = 1): string {
  let f = formatters.get(fractionDigits);
  if (!f) {
    f = new Intl.NumberFormat('es-CL', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    formatters.set(fractionDigits, f);
  }
  return f.format(value);
}
