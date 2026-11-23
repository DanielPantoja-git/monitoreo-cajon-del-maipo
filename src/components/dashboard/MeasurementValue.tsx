import { STATUS_SHORT } from '@/constants/labels';
import type { Measurement } from '@/types/domain';
import { formatDecimalCL } from '@/utils/number';

/**
 * Texto del valor de una medición. Los estados no cuantificables se muestran
 * como texto y nunca como número (PROMPT §6.4).
 */
export function formatMeasurementValue(m: Measurement): string {
  if (m.variableType === 'temperature') {
    return m.value === null ? STATUS_SHORT[m.status] || 'Sin dato' : `${formatDecimalCL(m.value)} °C`;
  }
  switch (m.status) {
    case 'quantified':
      return `${formatDecimalCL(m.value ?? 0)} mm`;
    case 'zero':
      return '0 mm';
    case 'overflow':
      return m.estimatedMinValue !== null
        ? `≥ ${formatDecimalCL(m.estimatedMinValue)} mm (rebalse)`
        : 'Rebalse (sin estimación)';
    case 'snow':
      return m.value !== null ? `${formatDecimalCL(m.value)} mm eq. (nieve)` : 'Nieve (no cuantificada)';
    default:
      return STATUS_SHORT[m.status];
  }
}

export function MeasurementValue({ m, className }: { m: Measurement; className?: string }) {
  return <span className={className}>{formatMeasurementValue(m)}</span>;
}
