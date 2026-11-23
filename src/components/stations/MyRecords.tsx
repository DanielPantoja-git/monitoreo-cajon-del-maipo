import { useQuery } from '@tanstack/react-query';
import { ClipboardList, CloudRain, MessageSquareText, Thermometer } from 'lucide-react';
import { formatMeasurementValue } from '@/components/dashboard/MeasurementValue';
import { ModerationBadge } from '@/components/dashboard/ModerationBadge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { OBSERVATION_CATEGORY_LABELS, STATUS_LABELS, VALIDATION_LABELS } from '@/constants/labels';
import { useSession } from '@/services/auth/SessionContext';
import { listMyMeasurements } from '@/services/measurements/submitService';
import { listMyObservations } from '@/services/observations/submitService';
import type { Measurement } from '@/types/domain';
import { formatChile, formatInterval } from '@/utils/datetime';

const VALIDATION_TONE = { pending_review: 'neutral', validated: 'ok', flagged: 'warn', rejected: 'warn' } as const;

/** Registros enviados por la persona (lo que ya está en el servidor). */
export function MyRecords({ stationName }: { stationName: (id: string) => string }) {
  const { session } = useSession();
  const uid = session?.user.id;
  const m = useQuery({ queryKey: ['my-measurements', uid], queryFn: () => listMyMeasurements(uid!), enabled: Boolean(uid) });
  const o = useQuery({ queryKey: ['my-observations', uid], queryFn: () => listMyObservations(uid!), enabled: Boolean(uid) });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><ClipboardList className="size-5 text-rain-500" /> Mis registros enviados</CardTitle>
      </CardHeader>
      <CardContent>
        {m.isLoading || o.isLoading ? (
          <Loading />
        ) : m.isError || o.isError ? (
          <LoadError />
        ) : !m.data?.length && !o.data?.length ? (
          <EmptyState icon={ClipboardList} title="Aún no ha enviado registros" />
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {(m.data ?? []).map((r) => {
              const meas = {
                ...r, variableType: r.variable_type, status: r.measurement_status, estimatedMinValue: r.estimated_min_value,
              } as unknown as Measurement;
              return (
                <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 font-semibold">
                      {r.variable_type === 'precipitation' ? <CloudRain className="size-4 text-rain-500" /> : <Thermometer className="size-4 text-temp-500" />}
                      {formatMeasurementValue(meas)}
                      <span className="font-normal text-muted">· {stationName(r.station_id)}</span>
                    </p>
                    <p className="text-xs text-muted">
                      {r.period_start && r.period_end ? formatInterval(r.period_start, r.period_end) : formatChile(r.measured_at)}
                      {' · '}{STATUS_LABELS[r.measurement_status]} · recibido {formatChile(r.received_at_server, 'dd/MM HH:mm')}
                    </p>
                  </div>
                  <Badge tone={VALIDATION_TONE[r.validation_status]}>{VALIDATION_LABELS[r.validation_status]}</Badge>
                </li>
              );
            })}
            {(o.data ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <MessageSquareText className="size-4 text-ok-500" /> {OBSERVATION_CATEGORY_LABELS[r.category]}
                    <span className="font-normal text-muted">· {r.sector}</span>
                  </p>
                  <p className="text-xs text-muted">{formatChile(r.observed_at)} · {r.description.slice(0, 80)}{r.description.length > 80 ? '…' : ''}</p>
                  {r.moderation_note && r.moderation_status !== 'pending_review' && (
                    <p className="mt-1 text-xs text-warn-700">Mensaje de la administración: {r.moderation_note}</p>
                  )}
                </div>
                <ModerationBadge status={r.moderation_status} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
