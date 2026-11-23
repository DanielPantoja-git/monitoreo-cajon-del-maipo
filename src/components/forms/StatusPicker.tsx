import {
  CircleHelp,
  CloudDrizzle,
  CloudOff,
  CloudRain,
  Droplets,
  Snowflake,
  Waves,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { MeasurementStatus } from '@/types/domain';
import { cn } from '@/utils/cn';

/** Estados explicados en lenguaje simple (PROMPT §6.4, §21). */
export const STATUS_OPTIONS: { value: MeasurementStatus; label: string; help: string; icon: LucideIcon }[] = [
  { value: 'quantified', label: 'Llovió y medí', help: 'Hay agua en el pluviómetro y pude leer los milímetros.', icon: CloudRain },
  { value: 'zero', label: 'No llovió (0 mm)', help: 'Revisé el pluviómetro y estaba vacío.', icon: Droplets },
  { value: 'trace', label: 'Traza', help: 'Cayeron gotas, pero muy pocas para poder medirlas.', icon: CloudDrizzle },
  { value: 'snow', label: 'Nieve o granizo', help: 'Cayó precipitación sólida en el pluviómetro.', icon: Snowflake },
  { value: 'overflow', label: 'Rebalsado', help: 'El agua superó la capacidad del recipiente.', icon: Waves },
  { value: 'not_measured', label: 'No pude revisar', help: 'No fui a ver el pluviómetro en este período.', icon: CloudOff },
  { value: 'instrument_unavailable', label: 'Pluviómetro dañado o ausente', help: 'Estaba roto, caído, movido o no estaba.', icon: Wrench },
  { value: 'doubtful', label: 'Lectura dudosa', help: 'No estoy seguro del valor (escala ilegible, agua turbia…).', icon: CircleHelp },
];

export function StatusPicker({
  value,
  onChange,
  name,
}: {
  value: MeasurementStatus;
  onChange: (v: MeasurementStatus) => void;
  name: string;
}) {
  return (
    <div role="radiogroup" aria-label="¿Qué encontró en el pluviómetro?" className="grid gap-2 sm:grid-cols-2">
      {STATUS_OPTIONS.map(({ value: v, label, help, icon: Icon }) => {
        const checked = v === value;
        return (
          <label
            key={v}
            className={cn(
              'flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 transition-colors',
              checked ? 'border-rain-500 bg-rain-50' : 'border-line bg-white hover:border-rain-500/40',
            )}
          >
            <input
              type="radio"
              name={name}
              value={v}
              checked={checked}
              onChange={() => onChange(v)}
              className="sr-only"
            />
            <Icon className={cn('mt-0.5 size-6 shrink-0', checked ? 'text-rain-600' : 'text-muted')} />
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="block text-sm text-muted">{help}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
