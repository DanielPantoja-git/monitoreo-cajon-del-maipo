import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadError, Loading } from '@/components/ui/loading';
import { createStation, listAllStations, updateStation, type AdminStation } from '@/services/admin/stationsAdmin';
import { StationForm } from './StationForm';

export function StationsAdmin() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ queryKey: ['admin-all-stations'], queryFn: listAllStations });
  const [editing, setEditing] = useState<AdminStation | 'new' | null>(null);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-all-stations'] });
    void qc.invalidateQueries({ queryKey: ['admin-stations'] });
    void qc.invalidateQueries({ queryKey: ['public-dataset'] });
  };

  if (isLoading) return <Loading />;
  if (isError) return <LoadError />;

  if (editing)
    return (
      <Card>
        <CardHeader><CardTitle>{editing === 'new' ? 'Nueva estación' : `Editar ${editing.station_code}`}</CardTitle></CardHeader>
        <CardContent>
          <StationForm
            station={editing === 'new' ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              if (editing === 'new') await createStation(input);
              else await updateStation(editing.id, input);
              refresh();
              setEditing(null);
            }}
          />
        </CardContent>
      </Card>
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Estaciones ({data?.length ?? 0})</CardTitle>
        <Button size="sm" onClick={() => setEditing('new')}><Plus /> Nueva estación</Button>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y divide-line">
          {data?.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{s.station_code} · {s.sector}</p>
                <p className="text-sm text-muted">{s.name} · {s.gauge_type ?? 'instrumento sin indicar'}</p>
                <p className="text-xs text-muted">
                  Pública: {s.latitude_public.toFixed(3)}, {s.longitude_public.toFixed(3)} · Exacta:{' '}
                  {s.latitude_private !== null ? `${s.latitude_private.toFixed(5)}, ${s.longitude_private.toFixed(5)}` : 'sin registrar'}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {s.is_simulated && <Badge tone="sim">Simulada</Badge>}
                  {!s.is_active && <Badge tone="warn">Inactiva</Badge>}
                  {!s.is_public && <Badge tone="neutral">No pública</Badge>}
                  {!s.is_calibrated && <Badge tone="warn">Sin calibración documentada</Badge>}
                </div>
              </div>
              <Button size="sm" variant="outline" onClick={() => setEditing(s)}><Pencil /> Editar</Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
