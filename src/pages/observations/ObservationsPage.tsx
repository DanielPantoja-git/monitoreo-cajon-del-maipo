import { Camera, LogIn, MessageSquareText, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { ModerationBadge } from '@/components/dashboard/ModerationBadge';
import { SourceBadge } from '@/components/dashboard/RecordBadges';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { OBSERVATION_CATEGORY_LABELS } from '@/constants/labels';
import { usePublicData } from '@/hooks/usePublicData';
import { useSession } from '@/services/auth/SessionContext';
import { formatChile } from '@/utils/datetime';
import { publicPhotoUrl } from '@/services/admin/moderationService';

export function ObservationsPage() {
  const { data, isLoading, isError } = usePublicData(90);
  const { role } = useSession();

  if (isLoading) return <Loading />;
  if (isError || !data) return <LoadError />;

  const list = [...data.observations].sort((a, b) => b.observedAt.localeCompare(a.observedAt));

  return (
    <>
      <PageHeader
        title="Observaciones de terreno"
        description="Reportes publicados por observadores comunitarios. Cada uno indica si fue verificado."
        actions={
          role === 'observer' || role === 'admin' ? (
            <Button asChild>
              <Link to="/registrar/observacion">
                <Plus /> Reportar observación
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link to="/ingresar">
                <LogIn /> Ingresar para reportar
              </Link>
            </Button>
          )
        }
      />
      <SimulatedNotice hasSimulated={data.hasSimulated} hasReal={data.hasReal} source="all" />

      {list.length === 0 ? (
        <Card>
          <EmptyState icon={MessageSquareText} title="No hay observaciones publicadas" />
        </Card>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {list.map((o) => (
            <li key={o.id}>
              <Card className="flex h-full flex-col gap-2 p-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <ModerationBadge status={o.moderationStatus} />
                  <SourceBadge source={o.source} />
                  {o.hasPhoto && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted">
                      <Camera className="size-3.5" /> Con fotografía
                    </span>
                  )}
                </div>
                <h2 className="font-bold">{OBSERVATION_CATEGORY_LABELS[o.category]}</h2>
                {o.publicPhotoPath && (
                  <img
                    src={publicPhotoUrl(o.publicPhotoPath)}
                    alt={`Fotografía: ${OBSERVATION_CATEGORY_LABELS[o.category]}`}
                    loading="lazy"
                    className="max-h-56 w-full rounded-lg object-cover"
                  />
                )}
                <p className="text-sm">{o.description}</p>
                <p className="mt-auto text-xs text-muted">
                  {o.sector} · Observado el {formatChile(o.observedAt, "dd/MM/yyyy 'a las' HH:mm")}
                </p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted">
        Las observaciones son aportes de la comunidad y no constituyen alertas. Las marcadas como "No verificada" aún no han sido revisadas por la administración.
      </p>
    </>
  );
}
