import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, CloudRain, MapPin, MessageSquareText, RadioTower, Thermometer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MyRecords } from '@/components/stations/MyRecords';
import { Button } from '@/components/ui/button';
import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { useSession } from '@/services/auth/SessionContext';
import { getMyStations } from '@/services/stations/stationsService';
import { formatChile } from '@/utils/datetime';
import { formatDecimalCL } from '@/utils/number';

function StationsList() {
  const { session, role } = useSession();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['my-stations', session?.user.id],
    queryFn: getMyStations,
    enabled: Boolean(session),
    staleTime: 10 * 60_000,
  });

  if (isLoading) return <Loading />;
  if (isError) return <LoadError />;
  if (!data?.length) {
    return (
      <Card>
        <EmptyState icon={RadioTower} title="Aún no tiene estaciones asignadas">
          La administración debe asignarle al menos una estación para que pueda registrar mediciones.
        </EmptyState>
      </Card>
    );
  }

  const nameOf = (id: string) => data.find((s) => s.id === id)?.sector ?? '—';
  return (
    <>
    <ul className="grid gap-3 md:grid-cols-2">
      {data.map((s) => (
        <li key={s.id}>
          <Card className="flex h-full flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="navy">{s.station_code}</Badge>
              {s.is_simulated && <Badge tone="sim">Simulada</Badge>}
              {s.is_calibrated ? (
                <Badge tone="ok"><CheckCircle2 /> Calibrada</Badge>
              ) : (
                <Badge tone="warn"><CircleAlert /> Sin calibración documentada</Badge>
              )}
            </div>
            <h2 className="text-lg font-bold">{s.sector}</h2>
            <p className="text-sm text-muted">{s.name}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">Instrumento</dt>
              <dd>{s.gauge_type ?? '—'}</dd>
              <dt className="text-muted">Capacidad</dt>
              <dd>{s.gauge_capacity_mm ? `${formatDecimalCL(s.gauge_capacity_mm, 0)} mm` : '—'}</dd>
              {s.latitude_private !== null && (
                <>
                  <dt className="text-muted">Ubicación exacta</dt>
                  <dd className="flex items-center gap-1">
                    <MapPin className="size-4 text-rain-500" />
                    {s.latitude_private.toFixed(5)}, {s.longitude_private.toFixed(5)}
                  </dd>
                </>
              )}
              {s.assigned_at && (
                <>
                  <dt className="text-muted">Asignada desde</dt>
                  <dd>{formatChile(s.assigned_at, 'dd/MM/yyyy')}</dd>
                </>
              )}
            </dl>
            {s.assigned_at && (
              <div className="mt-auto grid grid-cols-1 gap-2 pt-2 sm:grid-cols-3 md:grid-cols-1 xl:grid-cols-3">
                <Button asChild className="min-h-12"><Link to={`/registrar/precipitacion?estacion=${s.id}`}><CloudRain /> Lluvia</Link></Button>
                <Button asChild variant="outline" className="min-h-12"><Link to={`/registrar/temperatura?estacion=${s.id}`}><Thermometer /> Temperatura</Link></Button>
                <Button asChild variant="outline" className="min-h-12"><Link to="/registrar/observacion"><MessageSquareText /> Reportar</Link></Button>
              </div>
            )}
            {role === 'admin' && !s.assigned_at && (
              <p className="text-xs text-muted">Visible por ser administrador. Para registrar aquí, asígnese la estación.</p>
            )}
          </Card>
        </li>
      ))}
    </ul>
    <MyRecords stationName={nameOf} />
    </>
  );
}

export function MyStationsPage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <PageHeader
        title="Mis estaciones"
        description="Estaciones donde usted puede registrar mediciones. La ubicación exacta solo la ven usted y la administración."
      />
      <StationsList />
    </RequireRole>
  );
}
