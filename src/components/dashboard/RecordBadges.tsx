import { AlertTriangle, Bot, Clock, FlaskConical, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { SOURCE_LABELS, STATUS_LABELS, VALIDATION_LABELS } from '@/constants/labels';
import type { Measurement, MeasurementSource } from '@/types/domain';

/** Indicadores distintos por origen (PROMPT §14). */
export function SourceBadge({ source, deviceCode }: { source: MeasurementSource; deviceCode?: string | null }) {
  if (source === 'simulated')
    return (
      <Badge tone="sim" title="Registro simulado para pruebas">
        <FlaskConical /> Simulado{deviceCode ? ` · ${deviceCode}` : ''}
      </Badge>
    );
  if (source === 'automatic')
    return (
      <Badge tone="rain">
        <Bot /> {SOURCE_LABELS.automatic}
        {deviceCode ? ` · ${deviceCode}` : ''}
      </Badge>
    );
  return (
    <Badge tone="ok">
      <Users /> {SOURCE_LABELS.community}
    </Badge>
  );
}

const INCOMPLETE = new Set(['overflow', 'not_measured', 'instrument_unavailable', 'doubtful', 'snow']);

/** Estado de validación / completitud del registro. */
export function QualityBadges({ m }: { m: Measurement }) {
  return (
    <>
      {m.validationStatus === 'pending_review' && (
        <Badge tone="warn">
          <Clock /> {VALIDATION_LABELS.pending_review}
        </Badge>
      )}
      {m.validationStatus === 'flagged' && (
        <Badge tone="warn">
          <AlertTriangle /> {VALIDATION_LABELS.flagged}
        </Badge>
      )}
      {INCOMPLETE.has(m.status) && m.value === null && (
        <Badge tone="neutral" title={STATUS_LABELS[m.status]}>
          Información incompleta
        </Badge>
      )}
    </>
  );
}
