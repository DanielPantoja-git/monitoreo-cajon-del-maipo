import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_COLORS } from '@/constants/chartColors';
import { STATUS_LABELS } from '@/constants/labels';
import { formatMeasurementValue } from '@/components/dashboard/MeasurementValue';
import type { Measurement } from '@/types/domain';
import { formatChile, formatInterval } from '@/utils/datetime';
import { chartValue } from '@/utils/precipitation';
import { TooltipBox } from './ChartTooltip';

interface Point {
  key: string;
  label: string;
  value: number | null;
  m: Measurement;
}

/**
 * Una barra = UNA lectura (acumulado de su intervalo real). No se agrupa por
 * día civil ni se reparte la lluvia entre días (PROMPT §6.6). Los estados no
 * cuantificables quedan sin barra y se explican en el tooltip y bajo el gráfico.
 */
export function PrecipitationChart({ readings, height = 240 }: { readings: Measurement[]; height?: number }) {
  const data: Point[] = [...readings]
    .filter((m) => m.variableType === 'precipitation' && m.periodEnd)
    .sort((a, b) => a.periodEnd!.localeCompare(b.periodEnd!))
    .map((m) => ({
      key: m.id,
      label: formatChile(m.periodEnd!, 'EEE dd'),
      value: chartValue(m),
      m,
    }));

  const nonNumeric = data.filter((d) => d.value === null);

  return (
    <div>
      <p className="mb-1 text-xs font-medium text-muted">mm</p>
      <div style={{ height }} role="img" aria-label="Gráfico de barras de precipitación por lectura">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 8, left: -8, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: CHART_COLORS.grid }}
              tick={{ fill: CHART_COLORS.axis, fontSize: 12 }}
              interval="preserveStartEnd"
              minTickGap={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: CHART_COLORS.axis, fontSize: 12 }}
              allowDecimals={false}
              width={44}
            />
            <Tooltip
              cursor={{ fill: 'rgba(43,125,233,0.08)' }}
              content={({ active, payload }) => {
                const p = active && payload?.[0]?.payload as Point | undefined;
                if (!p) return null;
                return (
                  <TooltipBox title={formatMeasurementValue(p.m)}>
                    <p>Intervalo: {formatInterval(p.m.periodStart!, p.m.periodEnd!)}</p>
                    <p>{STATUS_LABELS[p.m.status]}</p>
                    {p.m.source === 'simulated' && <p className="text-sim-700">Dato simulado</p>}
                  </TooltipBox>
                );
              }}
            />
            <Bar dataKey="value" fill={CHART_COLORS.rain} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
              {/* Marca "0" explícita: distingue "sin lluvia" de "sin dato". */}
              <LabelList
                dataKey="value"
                content={({ x, y, width, value }) =>
                  value === 0 ? (
                    <text x={Number(x) + Number(width) / 2} y={Number(y) - 4} textAnchor="middle" fontSize={11} fill={CHART_COLORS.axis}>
                      0
                    </text>
                  ) : null
                }
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted">
        Cada barra es el acumulado de una lectura en su intervalo real (normalmente 08:00 del día anterior → 08:00 del día indicado). "0" = revisado sin precipitación; sin marca = sin valor numérico (ver abajo).
      </p>
      {nonNumeric.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5 text-xs" aria-label="Lecturas sin valor numérico">
          {nonNumeric.map((d) => (
            <li key={d.key} className="rounded-full border border-line bg-surface px-2 py-0.5 text-muted">
              {d.label}: <strong className="font-semibold text-ink">{formatMeasurementValue(d.m)}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
