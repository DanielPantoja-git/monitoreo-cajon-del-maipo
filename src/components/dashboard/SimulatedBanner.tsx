import { FlaskConical } from 'lucide-react';

/** Etiqueta obligatoria cuando se muestran datos de prueba (PROMPT §20). */
export function SimulatedBanner() {
  return (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-sim-100 bg-sim-50 px-4 py-3 text-sm text-sim-700"
    >
      <FlaskConical className="size-5 shrink-0" />
      <strong className="tracking-wide">DATOS SIMULADOS</strong>
      <span>
        — Valores ficticios para pruebas. No representan mediciones reales de San José de Maipo.
      </span>
    </div>
  );
}
