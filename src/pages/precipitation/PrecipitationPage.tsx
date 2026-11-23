import { useMemo, useState } from 'react';
import { CloudRain, Info } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { withoutSimulatedIfReal } from '@/services/measurements/repository';
import { PrecipitationChart } from '@/components/charts/PrecipitationChart';
import { MeasurementsTable } from '@/components/tables/MeasurementsTable';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { usePublicData } from '@/hooks/usePublicData';
import { useStationSelection } from '@/hooks/useStationSelection';
import { addCivilDays, chileDateOf, chileLocalToUtc, formatChile } from '@/utils/datetime';
import { formatDecimalCL } from '@/utils/number';
import { summarizePrecipitation } from '@/utils/precipitation';

export function PrecipitationPage() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isError } = usePublicData(days);
  const [stationId, setStationId] = useStationSelection(data?.stations);

  const view = useMemo(() => {
    if (!data) return null;
    const now = new Date();
    // El período se alinea a la hora de lectura (08:00) para no cortar intervalos.
    const rangeStart = chileLocalToUtc(addCivilDays(chileDateOf(now), -days), '08:00');
    // Una estación, una variable y SIN mezclar simulados con reales.
    const { items: stationPrecip, droppedSimulated } = withoutSimulatedIfReal(
      data.measurements.filter((m) => m.variableType === 'precipitation' && m.stationId === stationId),
    );
    const readings = stationPrecip.filter((m) => m.periodEnd && new Date(m.periodEnd) > rangeStart);
    const summary = summarizePrecipitation(stationPrecip, stationId, rangeStart, now);
    const showsSimulated = stationPrecip.some((m) => m.source === 'simulated');
    return { readings, summary, rangeStart, now, droppedSimulated, showsSimulated };
  }, [data, stationId, days]);

  if (isLoading) return <Loading />;
  if (isError || !data || !view) return <LoadError />;
  const { summary } = view;
  const station = data.stations.find((s) => s.id === stationId);

  const notes: string[] = [];
  if (summary.traceCount) notes.push(`${summary.traceCount} traza(s) no cuantificada(s)`);
  if (summary.missingCount) notes.push(`${summary.missingCount} lectura(s) no realizada(s)`);
  if (summary.snowCount) notes.push(`${summary.snowCount} registro(s) de nieve`);
  if (summary.overflowCount) notes.push(`${summary.overflowCount} rebalse(s)`);
  if (summary.doubtfulCount) notes.push(`${summary.doubtfulCount} lectura(s) dudosa(s)`);
  if (summary.overlappingCount) notes.push(`${summary.overlappingCount} lectura(s) superpuesta(s) en revisión`);
  if (summary.gapHours > 1) notes.push(`${Math.round(summary.gapHours)} h sin lecturas`);
  if (summary.partialIntervals.length) notes.push(`${summary.partialIntervals.length} intervalo(s) que cruzan el inicio del período no se suman`);

  return (
    <>
      <PageHeader title="Precipitaciones" description="Lecturas acumuladas por intervalo, estación por estación." />
      <SimulatedNotice hasSimulated={view.showsSimulated} hasReal={false} source="all" />
      {view.droppedSimulated > 0 && (
        <p className="text-sm text-sim-700">Esta estación tiene datos reales: se excluyen {view.droppedSimulated} lecturas simuladas del gráfico y del acumulado.</p>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2">
        <Select label="Estación" value={stationId} onChange={(e) => setStationId(e.target.value)}>
          {data.stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.sector} ({s.code})
            </option>
          ))}
        </Select>
        <Select label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Últimos 7 días</option>
          <option value={14}>Últimos 14 días</option>
          <option value={30}>Últimos 30 días</option>
        </Select>
      </div>

      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Precipitación por lectura</CardTitle>
              <CardDescription>{station?.name} · {station?.gaugeType}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {view.readings.length ? (
              <PrecipitationChart readings={view.readings} height={280} />
            ) : (
              <EmptyState icon={CloudRain} title="Sin lecturas en este período" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Resumen del período</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted">
              Desde {formatChile(view.rangeStart, 'dd/MM HH:mm')} hasta {formatChile(view.now, 'dd/MM HH:mm')}
            </p>
            <p className="text-4xl font-bold text-navy-900">
              {summary.isLowerBound && '≥ '}
              {formatDecimalCL(summary.totalMm)} <span className="text-xl font-semibold text-muted">mm</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {summary.isComplete ? (
                <Badge tone="ok">Período completo</Badge>
              ) : (
                <Badge tone="warn">Información incompleta</Badge>
              )}
              {summary.isLowerBound && <Badge tone="warn">Límite inferior (rebalse)</Badge>}
            </div>
            <p className="text-sm">{summary.countedReadings} lectura(s) con valor exacto sumadas.</p>
            {notes.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-sm text-muted">
                {notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Lecturas</CardTitle>
        </CardHeader>
        <CardContent>
          <MeasurementsTable
            rows={[...view.readings].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))}
            stations={data.stations}
          />
        </CardContent>
      </Card>

      <Card className="border-rain-100">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="size-5 text-rain-500" /> ¿Cómo se calcula el acumulado?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5 text-sm text-muted">
          <p>• Cada lectura representa la lluvia recogida entre dos momentos (su intervalo), no una medición instantánea.</p>
          <p>• Solo se suman las lecturas cuyo intervalo está completo dentro del período. Las que lo cruzan no se reparten entre días.</p>
          <p>• "Traza", "nieve", "no medido" y "lectura dudosa" nunca se convierten en milímetros.</p>
          <p>• Un rebalse se informa como "mayor o igual a" la capacidad o estimación, nunca como valor exacto.</p>
          <p>• Las lecturas con intervalos superpuestos se excluyen hasta su revisión, para no contar dos veces la misma lluvia.</p>
          <p>• Nunca se suman estaciones distintas: cada punto tiene sus propias condiciones.</p>
        </CardContent>
      </Card>
    </>
  );
}
