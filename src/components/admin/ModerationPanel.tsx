import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Eye, Globe, HelpCircle, ImageOff, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ModerationBadge } from '@/components/dashboard/ModerationBadge';
import { SourceBadge } from '@/components/dashboard/RecordBadges';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { MODERATION_LABELS, OBSERVATION_CATEGORY_LABELS } from '@/constants/labels';
import { listProfileNames } from '@/services/admin/auditService';
import {
  listObservationsForModeration,
  moderateObservation,
  publicPhotoUrl,
  signedOriginalPhoto,
  type ModerationItem,
} from '@/services/admin/moderationService';
import type { ModerationStatus } from '@/types/domain';
import { cn } from '@/utils/cn';
import { formatChile } from '@/utils/datetime';

const FILTERS: { key: string; label: string; statuses: ModerationStatus[] }[] = [
  { key: 'pending', label: 'Pendientes', statuses: ['pending_review'] },
  { key: 'clarify', label: 'Requieren aclaración', statuses: ['needs_clarification'] },
  { key: 'published', label: 'Publicadas', statuses: ['published_unverified', 'verified'] },
  { key: 'closed', label: 'Rechazadas o incorrectas', statuses: ['rejected', 'marked_incorrect'] },
];

const ACTIONS: { status: ModerationStatus; label: string; icon: typeof Globe; tone?: 'destructive' }[] = [
  { status: 'verified', label: 'Publicar como verificada', icon: CheckCircle2 },
  { status: 'published_unverified', label: 'Publicar sin verificar', icon: Globe },
  { status: 'needs_clarification', label: 'Pedir aclaración', icon: HelpCircle },
  { status: 'rejected', label: 'Rechazar', icon: XCircle, tone: 'destructive' },
  { status: 'marked_incorrect', label: 'Marcar incorrecta', icon: XCircle, tone: 'destructive' },
];

/** Moderación de observaciones (PROMPT §11.1). Nada se publica sin decisión de la administración. */
export function ModerationPanel() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState(FILTERS[0]);
  const list = useQuery({ queryKey: ['moderation', filter.key], queryFn: () => listObservationsForModeration(filter.statuses) });
  const names = useQuery({ queryKey: ['profile-names'], queryFn: listProfileNames });
  const [pending, setPending] = useState<{ item: ModerationItem; status: ModerationStatus } | null>(null);
  const [publishPhoto, setPublishPhoto] = useState(true);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const showPhoto = async (it: ModerationItem) => {
    if (!it.photo_path) return;
    setPhotos((p) => ({ ...p, [it.id]: 'cargando' }));
    try {
      const url = await signedOriginalPhoto(it.photo_path);
      setPhotos((p) => ({ ...p, [it.id]: url }));
    } catch {
      setPhotos((p) => ({ ...p, [it.id]: 'error' }));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            aria-selected={f.key === filter.key}
            onClick={() => setFilter(f)}
            className={cn('min-h-10 rounded-full px-4 text-sm font-semibold', f.key === filter.key ? 'bg-rain-500 text-white' : 'border border-line bg-white hover:bg-surface')}
          >
            {f.label}
          </button>
        ))}
      </div>
      {notice && <Alert tone="info">{notice}</Alert>}
      {list.isLoading ? (
        <Loading />
      ) : list.isError ? (
        <LoadError />
      ) : !list.data?.length ? (
        <Card><EmptyState icon={CheckCircle2} title="No hay observaciones en esta categoría" /></Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.data.map((it) => (
            <li key={it.id}>
              <Card>
                <CardContent className="flex flex-col gap-2 pt-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ModerationBadge status={it.moderation_status} />
                    <SourceBadge source={it.source} />
                  </div>
                  <h3 className="font-bold">{OBSERVATION_CATEGORY_LABELS[it.category]}</h3>
                  <p className="text-sm">{it.description}</p>
                  <p className="text-xs text-muted">
                    {it.sector ?? '—'}{it.location_note ? ` · ${it.location_note}` : ''} · Observado {formatChile(it.observed_at)} · Recibido {formatChile(it.received_at_server)}
                    {it.observer_id && ` · Por: ${names.data?.get(it.observer_id) ?? 'observador'}`}
                  </p>
                  {it.moderation_note && <p className="text-xs text-muted">Última decisión: {it.moderation_note}</p>}
                  {it.photo_path && (
                    <div>
                      {photos[it.id] && photos[it.id].startsWith('http') ? (
                        <img src={photos[it.id]} alt="Foto original enviada (privada)" className="max-h-64 rounded-lg border border-line" />
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => showPhoto(it)} disabled={photos[it.id] === 'cargando'}>
                          <Eye /> {photos[it.id] === 'error' ? 'No se pudo cargar la foto' : 'Ver foto original (privada)'}
                        </Button>
                      )}
                      {it.public_photo_path && <p className="mt-1 text-xs text-ok-600">Foto publicada: <a className="underline" href={publicPhotoUrl(it.public_photo_path)} target="_blank" rel="noreferrer">ver</a></p>}
                    </div>
                  )}
                  <div className="mt-1 flex flex-wrap gap-2">
                    {ACTIONS.filter((a) => a.status !== it.moderation_status).map(({ status, label, icon: Icon, tone }) => (
                      <Button
                        key={status}
                        size="sm"
                        variant={tone ? 'outline' : status === 'verified' ? 'default' : 'outline'}
                        className={tone ? 'text-red-700' : undefined}
                        onClick={() => {
                          setPublishPhoto(Boolean(it.photo_path));
                          setPending({ item: it, status });
                        }}
                      >
                        <Icon /> {label}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <ReasonDialog
        open={pending !== null}
        title={pending ? `${MODERATION_LABELS[pending.status]}` : ''}
        description={
          pending?.status === 'needs_clarification'
            ? 'El observador verá su mensaje en "Mis registros". Escriba qué necesita aclarar.'
            : 'La decisión queda registrada con su motivo. El texto público no se modifica.'
        }
        confirmLabel="Confirmar"
        destructive={pending?.status === 'rejected' || pending?.status === 'marked_incorrect'}
        onClose={() => setPending(null)}
        onConfirm={async (reason) => {
          if (!pending) return;
          const r = await moderateObservation({
            observation_id: pending.item.id,
            status: pending.status,
            reason,
            publish_photo: publishPhoto,
          });
          setNotice(r.note ?? `Observación actualizada: ${MODERATION_LABELS[pending.status]}.`);
          void qc.invalidateQueries({ queryKey: ['moderation'] });
          void qc.invalidateQueries({ queryKey: ['public-dataset'] });
        }}
      >
        {pending && pending.item.photo_path && (pending.status === 'verified' || pending.status === 'published_unverified') && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 accent-rain-500" checked={publishPhoto} onChange={(e) => setPublishPhoto(e.target.checked)} />
            <span>
              Publicar también la fotografía <span className="block text-xs text-muted">El servidor verificará que no contenga ubicación ni datos del teléfono antes de publicarla. Revise que no muestre personas, patentes ni viviendas identificables.</span>
            </span>
          </label>
        )}
        {pending && !pending.item.photo_path && (pending.status === 'verified' || pending.status === 'published_unverified') && (
          <p className="flex items-center gap-1.5 text-xs text-muted"><ImageOff className="size-4" /> Sin fotografía.</p>
        )}
      </ReasonDialog>
    </div>
  );
}
