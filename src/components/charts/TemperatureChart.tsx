import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CHART_COLORS } from '@/constants/chartColors';
import type { Measurement } from '@/types/domain';
import { formatChile } from '@/utils/datetime';
import { formatDecimalCL } from '@/utils/number';
import { TooltipBox } from './ChartTooltip';

interface Point {
  t: number;
  value: number;
  m: Measurement;
}

export function TemperatureChart({ readings, height = 240 }: { readings: Measurement[]; height?: number }) {
  const data: Point[] = readings
    .filter((m) => m.variableType === 'temperature' && m.value !== null)
    .map((m) => ({ t: new Date(m.measuredAt).getTime(), value: m.value!, m }))
    .sort((a, b) => a.t - b.t);

  const spanDays = data.length > 1 ? (data[data.length - 1].t - data[0].t) / 86_400_000 : 0;
  const tickFormat = spanDays > 2 ? 'EEE dd' : 'HH:mm';

  return (
    <div style={{ height }} role="img" aria-label="Gráfico de línea de temperatura">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 16, right: 12, left: -8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v: number) => formatChile(new Date(v), tickFormat)}
            tickLine={false}
            axisLine={{ stroke: CHART_COLORS.grid }}
            tick={{ fill: CHART_COLORS.axis, fontSize: 12 }}
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: CHART_COLORS.axis, fontSize: 12 }}
            width={44}
            allowDecimals={false}
            domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
            tickFormatter={(v: number) => `${formatDecimalCL(v, 0)}°`}
          />
          <Tooltip
            cursor={{ stroke: CHART_COLORS.axis, strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const p = active && payload?.[0]?.payload as Point | undefined;
              if (!p) return null;
              return (
                <TooltipBox title={`${formatDecimalCL(p.value)} °C`}>
                  <p>{formatChile(p.m.measuredAt, "dd/MM/yyyy HH:mm")}</p>
                  {p.m.notes && <p>{p.m.notes}</p>}
                  {p.m.source === 'simulated' && <p className="text-sim-700">Dato simulado</p>}
                </TooltipBox>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={CHART_COLORS.temp}
            strokeWidth={2}
            dot={data.length <= 31 ? { r: 3.5, fill: CHART_COLORS.temp, stroke: '#fff', strokeWidth: 2 } : false}
            activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
