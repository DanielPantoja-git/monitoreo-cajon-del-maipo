import { FlaskConical } from 'lucide-react';

/**
 * Etiqueta obligatoria cuando se muestran datos de prueba (PROMPT §20).
 * mode 'only': todo lo visible es simulado. 'mixed': hay reales y simulados
 * (identificados uno a uno; nunca se suman ni grafican juntos).
 */
export function SimulatedBanner({ mode = 'only' }: { mode?: 'only' | 'mixed' }) {
  return (
    <div role="note" className="flex flex-wrap items-center gap-2 rounded-xl border border-sim-100 bg-sim-50 px-4 py-3 text-sm text-sim-700">
      <FlaskConical className="size-5 shrink-0" />
      <strong className="tracking-wide">DATOS SIMULADOS</strong>
      <span>
        {mode === 'only'
          ? '— Valores ficticios para pruebas. No representan mediciones reales de San José de Maipo.'
          : '— Esta vista incluye registros de prueba, marcados con la etiqueta "Simulado". No se suman ni se grafican junto a datos reales.'}
      </span>
    </div>
  );
}

/** Decide si mostrar la etiqueta según lo que la persona está viendo. */
export function SimulatedNotice({ hasSimulated, hasReal, source }: { hasSimulated: boolean; hasReal: boolean; source: string }) {
  if (!hasSimulated) return null;
  if (source === 'real' || source === 'community' || source === 'automatic') return null;
  if (source === 'simulated' || !hasReal) return <SimulatedBanner mode="only" />;
  return <SimulatedBanner mode="mixed" />;
}
