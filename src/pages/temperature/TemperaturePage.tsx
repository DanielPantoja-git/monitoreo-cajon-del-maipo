import { useMemo, useState } from 'react';
import { Thermometer } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { withoutSimulatedIfReal } from '@/services/measurements/repository';
import { TemperatureChart } from '@/components/charts/TemperatureChart';
import { MeasurementsTable } from '@/components/tables/MeasurementsTable';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { usePublicData } from '@/hooks/usePublicData';
import { useStationSelection } from '@/hooks/useStationSelection';
import { formatDecimalCL } from '@/utils/number';

export function TemperaturePage() {
  const [days, setDays] = useState(7);
  const { data, isLoading, isError } = usePublicData(days);
  const [stationId, setStationId] = useStationSelection(data?.stations);

  const readings = useMemo(() => {
    if (!data) return [];
    const from = Date.now() - days * 86_400_000;
    return withoutSimulatedIfReal(
      data.measurements.filter(
        (m) => m.variableType === 'temperature' && m.stationId === stationId && new Date(m.measuredAt).getTime() >= from,
      ),
    ).items;
  }, [data, stationId, days]);

  if (isLoading) return <Loading />;
  if (isError || !data) return <LoadError />;
  const station = data.stations.find((s) => s.id === stationId);
  const values = readings.map((m) => m.value).filter((v): v is number => v !== null);
  const min = values.length ? Math.min(...values) : null;
  const max = values.length ? Math.max(...values) : null;

  return (
    <>
      <PageHeader title="Temperatura" description="Temperatura del aire registrada por estación." />
      <SimulatedNotice hasSimulated={readings.some((m) => m.source === 'simulated')} hasReal={false} source="all" />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2">
        <Select label="Estación" value={stationId} onChange={(e) => setStationId(e.target.value)}>
          {data.stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.sector} ({s.code})
            </option>
          ))}
        </Select>
        <Select label="Período" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={1}>Últimas 24 horas</option>
          <option value={7}>Últimos 7 días</option>
          <option value={30}>Últimos 30 días</option>
        </Select>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Temperatura (°C)</CardTitle>
            <CardDescription>{station?.name}</CardDescription>
          </div>
          {min !== null && max !== null && (
            <p className="text-sm text-muted">
              Mín. <strong className="text-ink">{formatDecimalCL(min)} °C</strong> · Máx.{' '}
              <strong className="text-ink">{formatDecimalCL(max)} °C</strong>
            </p>
          )}
        </CardHeader>
        <CardContent>
          {readings.length ? (
            <TemperatureChart readings={readings} height={300} />
          ) : (
            <EmptyState icon={Thermometer} title="Sin registros en este período" />
          )}
          <p className="mt-2 text-xs text-muted">
            Las temperaturas de distintas estaciones o sensores no se comparan directamente: dependen de la altura, la exposición y la protección del sensor frente al sol.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Registros</CardTitle>
        </CardHeader>
        <CardContent>
          <MeasurementsTable
            rows={[...readings].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt)).slice(0, 50)}
            stations={data.stations}
            showInterval={false}
          />
        </CardContent>
      </Card>
    </>
  );
}
