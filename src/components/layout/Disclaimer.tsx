import { Info } from 'lucide-react';
import { DISCLAIMER_TEXT } from '@/constants/app';
import { formatChile } from '@/utils/datetime';

/** Advertencia permanente (PROMPT §22). Se muestra en todas las páginas. */
export function Disclaimer() {
  return (
    <aside
      className="flex gap-3 rounded-xl border border-rain-100 bg-rain-50 p-4 text-sm leading-relaxed text-navy-900"
      aria-label="Advertencia sobre el uso de la información"
    >
      <Info className="mt-0.5 size-5 shrink-0 text-rain-600" />
      <div>
        <p>{DISCLAIMER_TEXT}</p>
        <p className="mt-1 text-xs text-muted">Versión del {formatChile(__APP_BUILD__, 'dd/MM/yyyy HH:mm')}</p>
      </div>
    </aside>
  );
}
