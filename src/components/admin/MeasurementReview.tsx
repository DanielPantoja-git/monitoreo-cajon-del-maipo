import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Flag, History, Pencil, XCircle } from 'lucide-react';
import { useState } from 'react';
import { formatMeasurementValue } from '@/components/dashboard/MeasurementValue';
import { SourceBadge } from '@/components/dashboard/RecordBadges';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/field';
import { LoadError, Loading } from '@/components/ui/loading';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { Select } from '@/components/ui/select';
import { STATUS_LABELS, VALIDATION_LABELS } from '@/constants/labels';
import { listProfileNames } from '@/services/admin/auditService';
import { listAllStations } from '@/services/admin/stationsAdmin';
import { correctMeasurement, listMeasurementsForReview, listRevisions, setValidation, type ReviewItem } from '@/services/admin/reviewService';
import type { Measurement, MeasurementStatus, ValidationStatus } from '@/types/domain';
import { chileInputToUtc, describeDelay, formatChile, formatInterval, hoursBetween, utcToChileInput } from '@/utils/datetime';
import { parseDecimalCL } from '@/utils/number';

const asMeasurement = (r: ReviewItem) =>
  ({ variableType: r.variable_type, status: r.measurement_status, value: r.value === null ? null : Number(r.value), estimatedMinValue: r.estimated_min_value === null ? null : Number(r.estimated_min_value) }) as Measurement;

type Action = { kind: 'validate' | 'reject' | 'flag' } | { kind: 'correct' };

/** Revisión y corrección de mediciones (PROMPT §16): nunca se sobrescribe en silencio. */
export function MeasurementReview() {
  const qc = useQueryClient();
  const [statuses, setStatuses] = useState<ValidationStatus[]>(['flagged', 'pending_review']);
  const [includeSim, setIncludeSim] = useState(false);
  const list = useQuery({ queryKey: ['review', statuses.join(), includeSim], queryFn: () => listMeasurementsForReview(statuses, includeSim) });
  const names = useQuery({ queryKey: ['profile-names'], queryFn: listProfileNames });
  const stations = useQuery({ queryKey: ['admin-all-stations'], queryFn: listAllStations });
  const [target, setTarget] = useState<{ item: ReviewItem; action: Action } | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const [corr, setCorr] = useState({ status: '' as MeasurementStatus | '', value: '', estimatedMin: '', start: '', end: '' });
  const [notice, setNotice] = useState<string | null>(null);
  const revisions = useQuery({ queryKey: ['revisions', history], queryFn: () => listRevisions(history!), enabled: Boolean(history) });

  const sector = (id: string) => stations.data?.find((s) => s.id === id)?.sector ?? '—';
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['review'] });
    void qc.invalidateQueries({ queryKey: ['public-dataset'] });
    void qc.invalidateQueries({ queryKey: ['revisions'] });
  };

  const openCorrect = (it: ReviewItem) => {
    setCorr({
      status: it.measurement_status,
      value: it.value === null ? '' : String(it.value).replace('.', ','),
      estimatedMin: it.estimated_min_value === null ? '' : String(it.estimated_min_value).replace('.', ','),
      start: it.period_start ? utcToChileInput(it.period_start) : '',
      end: it.period_end ? utcToChileInput(it.period_end) : '',
    });
    setTarget({ item: it, action: { kind: 'correct' } });
  };

  const confirm = async (reason: string) => {
    if (!target) return;
    const { item, action } = target;
    try {
      if (action.kind === 'validate') await setValidation(item.id, 'validated', reason);
      if (action.kind === 'reject') await setValidation(item.id, 'rejected', reason);
      if (action.kind === 'flag') await setValidation(item.id, 'flagged', reason);
      if (action.kind === 'correct') {
        const changes: Record<string, unknown> = {};
        if (corr.status && corr.status !== item.measurement_status) changes.measurement_status = corr.status;
        const v = corr.value.trim() === '' ? null : parseDecimalCL(corr.value);
        if (corr.value.trim() !== '' && v === null) throw new Error('Valor inválido (use coma decimal)');
        if (v !== (item.value === null ? null : Number(item.value))) changes.value = v;
        const em = corr.estimatedMin.trim() === '' ? null : parseDecimalCL(corr.estimatedMin);
        if (em !== (item.estimated_min_value === null ? null : Number(item.estimated_min_value))) changes.estimated_min_value = em;
        if (item.period_start && corr.start && corr.start !== utcToChileInput(item.period_start)) changes.period_start = chileInputToUtc(corr.start)?.toISOString();
        if (item.period_end && corr.end && corr.end !== utcToChileInput(item.period_end)) changes.period_end = chileInputToUtc(corr.end)?.toISOString();
        if (!Object.keys(changes).length) throw new Error('No hay cambios que guardar');
        await correctMeasurement(item.id, changes, reason);
      }
      setNotice('Cambio guardado. La versión anterior quedó en el historial.');
      refresh();
    } catch (e) {
      const err = e as { message?: string };
      throw new Error(err.message?.includes('check constraint') ? 'La combinación de estado y valor no es válida (p. ej., "traza" no lleva número; "0 mm" exige 0).' : (err.message ?? 'No fue posible guardar'));
    }
  };

  const toggle = (s: ValidationStatus) => setStatuses((p) => (p.includes(s) ? p.filter((x) => x !== s) : [...p, s]));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-3 text-sm">
        {(['flagged', 'pending_review', 'validated', 'rejected'] as ValidationStatus[]).map((s) => (
          <label key={s} className="flex items-center gap-2">
            <input type="checkbox" className="size-5 accent-rain-500" checked={statuses.includes(s)} onChange={() => toggle(s)} /> {VALIDATION_LABELS[s]}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-5 accent-rain-500" checked={includeSim} onChange={(e) => setIncludeSim(e.target.checked)} /> Incluir simulados
        </label>
      </div>
      {notice && <Alert tone="success">{notice}</Alert>}
      {list.isLoading ? <Loading /> : list.isError ? <LoadError /> : !list.data?.length ? (
        <Card><EmptyState icon={CheckCircle2} title="No hay mediciones con estos filtros" /></Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.data.map((it) => {
            const late = hoursBetween(it.period_end ?? it.measured_at, it.received_at_server);
            const systemNote = it.notes?.split('\n').filter((l) => l.startsWith('[Sistema]')).join(' ');
            return (
              <li key={it.id}>
                <Card>
                  <CardContent className="flex flex-col gap-2 pt-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={it.validation_status === 'flagged' ? 'warn' : it.validation_status === 'validated' ? 'ok' : 'neutral'}>{VALIDATION_LABELS[it.validation_status]}</Badge>
                      <SourceBadge source={it.source} />
                    </div>
                    <p className="font-semibold">
                      {it.variable_type === 'precipitation' ? 'Lluvia' : 'Temperatura'} · {formatMeasurementValue(asMeasurement(it))} · {sector(it.station_id)}
                    </p>
                    <p className="text-xs text-muted">
                      {STATUS_LABELS[it.measurement_status]} · {it.period_start && it.period_end ? `Intervalo ${formatInterval(it.period_start, it.period_end)}` : formatChile(it.measured_at)}
                      {' · '}Recibido {formatChile(it.received_at_server)}{late > 6 ? ` (${describeDelay(late)} después)` : ''}
                      {it.observer_id && ` · Por: ${names.data?.get(it.observer_id) ?? 'observador'}`}
                    </p>
                    {systemNote && <Alert tone="warn">{systemNote}</Alert>}
                    {it.notes && <p className="text-sm text-muted">{it.notes.split('\n').filter((l) => !l.startsWith('[Sistema]')).join(' ')}</p>}
                    <div className="flex flex-wrap gap-2">
                      {it.validation_status !== 'validated' && <Button size="sm" onClick={() => setTarget({ item: it, action: { kind: 'validate' } })}><CheckCircle2 /> Validar</Button>}
                      <Button size="sm" variant="outline" onClick={() => openCorrect(it)}><Pencil /> Corregir</Button>
                      {it.validation_status !== 'flagged' && <Button size="sm" variant="outline" onClick={() => setTarget({ item: it, action: { kind: 'flag' } })}><Flag /> Marcar para revisión</Button>}
                      {it.validation_status !== 'rejected' && <Button size="sm" variant="outline" className="text-red-700" onClick={() => setTarget({ item: it, action: { kind: 'reject' } })}><XCircle /> Rechazar</Button>}
                      <Button size="sm" variant="ghost" onClick={() => setHistory(history === it.id ? null : it.id)}><History /> Historial</Button>
                    </div>
                    {history === it.id && (
                      <div className="rounded-lg bg-surface p-3 text-sm">
                        {revisions.isLoading ? 'Cargando…' : !revisions.data?.length ? 'Sin correcciones: es la versión original.' : (
                          <ul className="flex flex-col gap-2">
                            {revisions.data.map((r) => {
                              const prev = r.previous_version as Record<string, unknown>;
                              const next = r.new_version as Record<string, unknown>;
                              const changed = Object.keys(next).filter((k) => !['updated_at'].includes(k) && JSON.stringify(prev[k]) !== JSON.stringify(next[k]));
                              return (
                                <li key={r.id}>
                                  <p className="font-semibold">{formatChile(r.changed_at)} · {r.changed_by ? names.data?.get(r.changed_by) ?? 'administración' : 'sistema'}</p>
                                  <p className="text-muted">Motivo: {r.reason}</p>
                                  <ul className="text-xs">
                                    {changed.map((k) => (<li key={k}><code>{k}</code>: {JSON.stringify(prev[k])} → {JSON.stringify(next[k])}</li>))}
                                  </ul>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ReasonDialog
        open={target !== null}
        title={target ? { validate: 'Validar medición', reject: 'Rechazar medición', flag: 'Marcar para revisión', correct: 'Corregir medición' }[target.action.kind] : ''}
        description={target?.action.kind === 'reject' ? 'Una medición rechazada no se muestra ni se suma, pero se conserva en el historial.' : 'El registro original se conserva; el cambio queda versionado con su motivo.'}
        confirmLabel="Guardar"
        destructive={target?.action.kind === 'reject'}
        onClose={() => setTarget(null)}
        onConfirm={confirm}
      >
        {target?.action.kind === 'correct' && (
          <div className="grid gap-3">
            <Select label="Estado de la lectura" value={corr.status} onChange={(e) => setCorr((c) => ({ ...c, status: e.target.value as MeasurementStatus }))}>
              {Object.entries(STATUS_LABELS).map(([k, l]) => (<option key={k} value={k}>{l}</option>))}
            </Select>
            <TextField label="Valor (vacío si el estado no lleva número)" inputMode="decimal" value={corr.value} onChange={(e) => setCorr((c) => ({ ...c, value: e.target.value }))} />
            {corr.status === 'overflow' && <TextField label="Mínimo estimado (mm)" inputMode="decimal" value={corr.estimatedMin} onChange={(e) => setCorr((c) => ({ ...c, estimatedMin: e.target.value }))} />}
            {target.item.period_start && (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Inicio del período" type="datetime-local" value={corr.start} onChange={(e) => setCorr((c) => ({ ...c, start: e.target.value }))} />
                <TextField label="Fin del período" type="datetime-local" value={corr.end} onChange={(e) => setCorr((c) => ({ ...c, end: e.target.value }))} />
              </div>
            )}
          </div>
        )}
      </ReasonDialog>
    </div>
  );
}
