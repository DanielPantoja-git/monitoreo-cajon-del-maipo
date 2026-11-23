import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { StationsMap } from '@/components/maps/StationsMap';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadError, Loading } from '@/components/ui/loading';
import { usePublicData } from '@/hooks/usePublicData';
import { cn } from '@/utils/cn';

export function MapPage() {
  const { data, isLoading, isError } = usePublicData(90);
  const [selected, setSelected] = useState<string | undefined>();

  if (isLoading) return <Loading />;
  if (isError || !data) return <LoadError />;

  return (
    <>
      <PageHeader
        title="Mapa de monitoreo"
        description="Las áreas marcan el sector aproximado de cada estación. No se publican ubicaciones exactas ni domicilios."
      />
      <SimulatedNotice hasSimulated={data.hasSimulated} hasReal={data.hasReal} source="all" />
      <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
        <StationsMap stations={data.stations} height={480} selectedId={selected} />
        <Card>
          <CardHeader>
            <CardTitle>Estaciones</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2">
              {data.stations.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(s.id === selected ? undefined : s.id)}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-lg border p-3 text-left hover:bg-surface',
                      s.id === selected ? 'border-rain-500 bg-rain-50' : 'border-line',
                    )}
                    aria-pressed={s.id === selected}
                  >
                    <MapPin className="mt-0.5 size-5 shrink-0 text-rain-500" />
                    <span className="min-w-0">
                      <span className="block font-semibold">{s.sector}</span>
                      <span className="block text-sm text-muted">{s.code} · {s.gaugeType}</span>
                      {s.isSimulated && <Badge tone="sim" className="mt-1">Simulada</Badge>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <p className="text-sm text-muted">
        Una medición representa las condiciones de su punto, no de toda la comuna: en el Cajón del Maipo la lluvia y la temperatura varían con la altura y la exposición.
      </p>
    </>
  );
}
