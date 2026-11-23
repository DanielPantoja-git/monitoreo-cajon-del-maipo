import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, CloudRain, Cpu, MessageSquareText, RadioTower, Thermometer } from 'lucide-react';
import { WelcomeHero } from '@/components/dashboard/WelcomeHero';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { StatCard } from '@/components/dashboard/StatCard';
import { FiltersBar } from '@/components/dashboard/FiltersBar';
import { formatMeasurementValue } from '@/components/dashboard/MeasurementValue';
import { PrecipitationChart } from '@/components/charts/PrecipitationChart';
import { TemperatureChart } from '@/components/charts/TemperatureChart';
import { StationsMap } from '@/components/maps/StationsMap';
import { MeasurementsTable } from '@/components/tables/MeasurementsTable';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { DEVICE_STALE_HOURS } from '@/constants/app';
import { usePublicData } from '@/hooks/usePublicData';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { Alert } from '@/components/ui/alert';
import { applyFilters, DEFAULT_FILTERS, defaultSourceFor, withoutSimulatedIfReal, type MeasurementFilters } from '@/services/measurements/repository';
import type { Measurement } from '@/types/domain';
import { describeDelay, formatChile, formatInterval, hoursBetween } from '@/utils/datetime';

const latest = (list: Measurement[]) =>
  list.reduce<Measurement | null>((acc, m) => (!acc || m.measuredAt > acc.measuredAt ? m : acc), null);

export function DashboardPage() {
  const [filters, setFilters] = useState<MeasurementFilters>(DEFAULT_FILTERS);
  const { data, isLoading, isError } = usePublicData(filters.days);
  const online = useOnlineStatus();
  const [sourceInitialized, setSourceInitialized] = useState(false);

  // Si existen datos reales, por defecto se ocultan los simulados.
  useEffect(() => {
    if (data && !sourceInitialized) {
      setFilters((f) => ({ ...f, source: defaultSourceFor(data) }));
      setSourceInitialized(true);
    }
  }, [data, sourceInitialized]);

  const view = useMemo(() => {
    if (!data) return null;
    const filtered = applyFilters(data.measurements, filters);
    // Gráficos y "últimos valores": nunca mezclar simulados con reales.
    const { items: chartable, droppedSimulated } = withoutSimulatedIfReal(filtered);
    const chartStationId = filters.stationId === 'all' ? data.stations[0]?.id : filters.stationId;
    const chartStation = data.stations.find((s) => s.id === chartStationId);
    const precip = chartable.filter((m) => m.variableType === 'precipitation');
    const temp = chartable.filter((m) => m.variableType === 'temperature');
    return {
      filtered,
      chartStation,
      chartPrecip: precip.filter((m) => m.stationId === chartStationId),
      chartTemp: temp.filter((m) => m.stationId === chartStationId),
      lastPrecip: latest(precip),
      lastTemp: latest(temp),
      droppedSimulated,
      recent: [...filtered].sort((a, b) => b.receivedAtServer.localeCompare(a.receivedAtServer)).slice(0, 6),
    };
  }, [data, filters]);

  if (isLoading) return <Loading />;
  if (isError || !data || !view) return <LoadError />;

  const stationOf = (id?: string) => data.stations.find((s) => s.id === id);
  const lastDevice = data.devices.reduce<string | null>(
    (acc, d) => (d.lastSeenAt && (!acc || d.lastSeenAt > acc) ? d.lastSeenAt : acc),
    null,
  );
  const deviceStale = lastDevice ? hoursBetween(lastDevice, new Date().toISOString()) > DEVICE_STALE_HOURS : true;
  const showPrecip = filters.variable !== 'temperature';
  const showTemp = filters.variable !== 'precipitation';

  return (
    <>
      <WelcomeHero />
      {!online && data && (
        <Alert tone="warn">
          Sin conexión: se muestran los datos descargados el {formatChile(data.fetchedAt, "dd/MM/yyyy 'a las' HH:mm")}. Se actualizarán al recuperar la señal.
        </Alert>
      )}
      <SimulatedNotice hasSimulated={data.hasSimulated} hasReal={data.hasReal} source={filters.source} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <StatCard
          icon={CloudRain}
          tone="rain"
          value={view.lastPrecip ? formatMeasurementValue(view.lastPrecip) : '—'}
          label="Última precipitación"
          detail={
            view.lastPrecip && (
              <>
                {stationOf(view.lastPrecip.stationId)?.sector} ·{' '}
                {formatInterval(view.lastPrecip.periodStart!, view.lastPrecip.periodEnd!)}
              </>
            )
          }
        />
        <StatCard
          icon={Thermometer}
          tone="temp"
          value={view.lastTemp ? formatMeasurementValue(view.lastTemp) : '—'}
          label="Última temperatura"
          detail={view.lastTemp && <>{stationOf(view.lastTemp.stationId)?.sector} · {formatChile(view.lastTemp.measuredAt, 'dd/MM HH:mm')}</>}
        />
        <StatCard
          icon={RadioTower}
          tone="ok"
          value={data.stations.filter((s) => s.isActive).length}
          label="Estaciones activas"
        />
        <StatCard
          icon={MessageSquareText}
          tone="ok"
          value={data.observations.length}
          label="Observaciones publicadas"
        />
        <StatCard
          icon={Cpu}
          tone="navy"
          value={lastDevice ? formatChile(lastDevice, 'HH:mm') : '—'}
          label="Último contacto de dispositivo"
          detail={
            lastDevice &&
            (deviceStale
              ? `Sin transmitir hace ${describeDelay(hoursBetween(lastDevice, new Date().toISOString()))}`
              : formatChile(lastDevice, 'dd/MM/yyyy'))
          }
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
        <FiltersBar value={filters} onChange={setFilters} stations={data.stations} />
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Clock className="size-3.5" />
          Consultado: {formatChile(data.fetchedAt, "dd/MM/yyyy HH:mm")} · Última recepción en el servidor:{' '}
          {data.lastReceivedAt ? formatChile(data.lastReceivedAt, "dd/MM/yyyy HH:mm") : 'sin registros'} (hora de Chile). Solo se muestran registros recibidos en el servidor.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {showPrecip && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Precipitación por lectura</CardTitle>
                <CardDescription>{view.chartStation?.name}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {view.chartPrecip.length ? (
                <PrecipitationChart readings={view.chartPrecip} />
              ) : (
                <EmptyState icon={CloudRain} title="Sin lecturas para estos filtros" />
              )}
              {filters.stationId === 'all' && (
                <p className="mt-2 text-xs text-muted">Los gráficos muestran una estación a la vez: las estaciones no se suman entre sí.</p>
              )}
              {view.droppedSimulated > 0 && (
                <p className="mt-1 text-xs text-sim-700">Se excluyen {view.droppedSimulated} registros simulados para no mezclarlos con datos reales.</p>
              )}
            </CardContent>
          </Card>
        )}
        {showTemp && (
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Temperatura</CardTitle>
                <CardDescription>{view.chartStation?.name}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {view.chartTemp.length ? (
                <TemperatureChart readings={view.chartTemp} />
              ) : (
                <EmptyState icon={Thermometer} title="Sin lecturas para estos filtros" />
              )}
            </CardContent>
          </Card>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card>
          <CardHeader>
            <CardTitle>Registros recientes</CardTitle>
            <Link to="/historial" className="flex items-center gap-1 text-sm font-semibold text-rain-600 hover:underline">
              Ver historial <ArrowRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent>
            {view.recent.length ? (
              <MeasurementsTable rows={view.recent} stations={data.stations} showInterval={false} />
            ) : (
              <EmptyState icon={CloudRain} title="No hay registros con estos filtros">
                {!data.hasReal && (filters.source === 'community' || filters.source === 'automatic' || filters.source === 'real')
                  ? 'Aún no existen mediciones reales en la plataforma. Elija "Todos (incluye simulados)" para ver los datos de prueba.'
                  : null}
              </EmptyState>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Mapa de la comuna</CardTitle>
              <CardDescription>Ubicaciones aproximadas por sector</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <StationsMap stations={data.stations} selectedId={filters.stationId === 'all' ? undefined : filters.stationId} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
