import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CloudRain, Info, Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { RequireRole } from '@/components/auth/RequireRole';
import { ConfirmSummary } from '@/components/forms/ConfirmSummary';
import { FormSection } from '@/components/forms/FormSection';
import { OfflineSubmitNotice } from '@/components/forms/OfflineSubmitNotice';
import { PhotoPicker } from '@/components/forms/PhotoPicker';
import { STATUS_OPTIONS, StatusPicker } from '@/components/forms/StatusPicker';
import { SaveOutcome } from '@/components/forms/SubmitSuccess';
import { localUnsyncedPrecipitation } from '@/pwa/offline-storage/localReadings';
import type { QueueItem } from '@/pwa/offline-storage/queue';
import { saveRecord } from '@/services/offline/saveRecord';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/field';
import { LoadError, Loading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { TextareaField } from '@/components/ui/textarea-field';
import { useAssignedStations } from '@/hooks/useAssignedStations';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useValidationSettings } from '@/hooks/useValidationSettings';
import {
  buildPrecipitationRow,
  makePrecipitationSchema,
  precipitationWarnings,
  type PrecipitationFormValues,
} from '@/services/measurements/precipitationForm';
import { findOverlappingReadings, getLastPrecipitationEnd } from '@/services/measurements/submitService';
import { useSession } from '@/services/auth/SessionContext';
import { chileInputToUtc, formatChile, formatInterval, utcToChileInput } from '@/utils/datetime';
import { formatDecimalCL, parseDecimalCL } from '@/utils/number';

const FORM_LABEL: Record<string, string> = { rain: 'Lluvia', drizzle: 'Llovizna', hail: 'Granizo', mixed: 'Mixta', unknown: 'No sé' };

function defaults(stationId: string): PrecipitationFormValues {
  const now = new Date();
  const nowInput = utcToChileInput(now);
  return {
    stationId,
    periodStart: utcToChileInput(new Date(now.getTime() - 86_400_000)),
    periodEnd: nowInput,
    readingAt: nowInput,
    status: 'quantified',
    value: '',
    confirmedChecked: false,
    precipitationForm: 'rain',
    snowMelted: false,
    snowMeltMethod: '',
    estimatedMin: '',
    notes: '',
  };
}

function PrecipitationForm() {
  const { session } = useSession();
  const { stations, isLoading, isError } = useAssignedStations();
  const [params] = useSearchParams();
  const online = useOnlineStatus();
  const settings = useValidationSettings();
  const qc = useQueryClient();

  const [photo, setPhoto] = useState<Blob | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [overlapWarning, setOverlapWarning] = useState<string | null>(null);
  const [lastEnd, setLastEnd] = useState<string | null>(null);
  const [result, setResult] = useState<QueueItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Un identificador por intento de registro: los reintentos no duplican.
  const [externalId, setExternalId] = useState(() => crypto.randomUUID());

  const limits = useMemo(
    () => ({ maxMm: settings.precipitationMaxMm, futureToleranceMin: settings.futureToleranceMin }),
    [settings],
  );
  const resolver: Resolver<PrecipitationFormValues> = (values, ctx, opts) =>
    zodResolver(makePrecipitationSchema({ ...limits, now: new Date() }))(values, ctx, opts);

  const form = useForm<PrecipitationFormValues>({ resolver, defaultValues: defaults('') });
  const { register, control, watch, setValue, getFieldState, handleSubmit, formState: { errors } } = form;
  const v = watch();
  const station = stations.find((s) => s.id === v.stationId);

  // Estación inicial: ?estacion=… o la primera asignada.
  useEffect(() => {
    if (!v.stationId && stations.length) {
      const wanted = params.get('estacion');
      setValue('stationId', stations.find((s) => s.id === wanted)?.id ?? stations[0].id);
    }
  }, [stations, params, v.stationId, setValue]);

  // Continuidad: el período empieza donde terminó la lectura anterior de la estación.
  useEffect(() => {
    if (!v.stationId) return;
    let alive = true;
    Promise.all([
      getLastPrecipitationEnd(v.stationId).catch(() => null),
      session ? localUnsyncedPrecipitation(session.user.id, v.stationId) : Promise.resolve([]),
    ]).then(([serverEnd, local]) => {
      if (!alive) return;
      // Fin más reciente entre el servidor y lo guardado en el teléfono sin enviar.
      const end = [serverEnd, ...local.map((l) => l.periodEnd)].filter(Boolean).sort().at(-1) ?? null;
      setLastEnd(end);
      const recent = end && Date.now() - new Date(end).getTime() < 10 * 86_400_000;
      if (recent && !getFieldState('periodStart').isDirty) setValue('periodStart', utcToChileInput(end));
    });
    return () => {
      alive = false;
    };
  }, [v.stationId, getFieldState, setValue, session]);

  const mutation = useMutation({
    mutationFn: async (values: PrecipitationFormValues) => {
      const st = stations.find((s) => s.id === values.stationId);
      return saveRecord({
        id: externalId,
        kind: 'measurement',
        ownerId: session!.user.id,
        stationId: values.stationId,
        row: buildPrecipitationRow(values, { externalId, now: new Date() }),
        photo,
        summary: `Lluvia · ${st?.sector ?? ''} · ${values.periodStart.replace('T', ' ')} → ${values.periodEnd.replace('T', ' ')}`,
      });
    },
    onSuccess: (r) => {
      setResult(r);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['my-measurements'] });
    },
    onError: () => setSubmitError('No fue posible guardar en el teléfono. Revise el espacio disponible e intente nuevamente.'),
  });

  if (isLoading) return <Loading />;
  if (isError) return <LoadError />;
  if (!stations.length)
    return (
      <Card>
        <EmptyState icon={CloudRain} title="No tiene estaciones asignadas">
          Solo puede registrar en estaciones que la administración le haya asignado.
        </EmptyState>
      </Card>
    );

  if (result)
    return (
      <SaveOutcome
        item={result}
        sentTitle="Medición guardada y enviada"
        detail={`${station?.sector ?? ''} · ${formatInterval(chileInputToUtc(v.periodStart)!.toISOString(), chileInputToUtc(v.periodEnd)!.toISOString())}`}
        onAnother={() => {
          setResult(null);
          setPhoto(null);
          setExternalId(crypto.randomUUID());
          form.reset({ ...defaults(v.stationId), periodStart: v.periodEnd });
        }}
      />
    );

  const warnings = [
    ...precipitationWarnings(v, { ...limits, now: new Date() }),
    ...(overlapWarning ? [overlapWarning] : []),
  ];
  const gapNote =
    lastEnd && chileInputToUtc(v.periodStart) && Math.abs(chileInputToUtc(v.periodStart)!.getTime() - new Date(lastEnd).getTime()) > 60_000
      ? `La lectura anterior de esta estación terminó el ${formatChile(lastEnd, "dd/MM 'a las' HH:mm")}. Si el período no empieza ahí, quedará un hueco o una superposición.`
      : null;

  const openConfirm = handleSubmit(async (values) => {
    setSubmitError(null);
    setOverlapWarning(null);
    const s = chileInputToUtc(values.periodStart)!.toISOString();
    const e = chileInputToUtc(values.periodEnd)!.toISOString();
    const local = (await localUnsyncedPrecipitation(session!.user.id, values.stationId)).filter(
      (l) => l.periodStart < e && l.periodEnd > s,
    );
    const overlaps = [
      ...(await findOverlappingReadings(values.stationId, s, e)),
      ...local.map((l) => ({ period_start: l.periodStart, period_end: l.periodEnd })),
    ];
    if (overlaps.length)
      setOverlapWarning(
        `Ya existe ${overlaps.length === 1 ? 'una lectura' : `${overlaps.length} lecturas`} que cubre parte de este período (${overlaps
          .map((o) => formatInterval(o.period_start!, o.period_end!))
          .join('; ')}). Si continúa, quedarán marcadas para revisión y no se sumarán dos veces.`,
      );
    setConfirming(true);
  });

  const statusLabel = STATUS_OPTIONS.find((o) => o.value === v.status)?.label ?? v.status;
  const valueText = (() => {
    const n = parseDecimalCL(v.value);
    if (v.status === 'quantified' && n !== null) return `${formatDecimalCL(n)} mm`;
    if (v.status === 'zero') return '0 mm';
    if (v.status === 'snow') return v.snowMelted && n !== null ? `${formatDecimalCL(n)} mm (equivalente en agua)` : 'Sin cantidad (no se inventan milímetros)';
    if (v.status === 'overflow') {
      const m = parseDecimalCL(v.estimatedMin);
      return m !== null ? `Al menos ${formatDecimalCL(m)} mm (límite inferior)` : 'Cantidad desconocida (rebalse)';
    }
    return 'Sin valor numérico';
  })();

  return (
    <form onSubmit={openConfirm} noValidate className="flex flex-col gap-5">
      {!online && <OfflineSubmitNotice />}

      <FormSection step={1} title="Estación y período" hint="La lluvia del pluviómetro es la acumulada desde la lectura anterior hasta esta.">
        <Select label="Estación" {...register('stationId')}>
          {stations.map((s) => (
            <option key={s.id} value={s.id}>{s.station_code} · {s.sector}</option>
          ))}
        </Select>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Inicio del período" type="datetime-local" error={errors.periodStart?.message} {...register('periodStart')} />
          <TextField label="Fin del período" type="datetime-local" error={errors.periodEnd?.message} {...register('periodEnd')} />
          <TextField label="Hora de lectura" type="datetime-local" error={errors.readingAt?.message} {...register('readingAt')} />
        </div>
        <p className="flex gap-2 text-xs text-muted"><Info className="size-4 shrink-0" /> Horas de Chile continental. El inicio se completa con el fin de la lectura anterior.</p>
        {gapNote && <Alert tone="info">{gapNote}</Alert>}
      </FormSection>

      <FormSection step={2} title="¿Qué encontró en el pluviómetro?">
        <Controller control={control} name="status" render={({ field }) => <StatusPicker name={field.name} value={field.value} onChange={field.onChange} />} />
      </FormSection>

      <FormSection step={3} title="Detalle de la lectura">
        {v.status === 'quantified' && (
          <>
            <TextField
              label="Milímetros medidos"
              inputMode="decimal"
              placeholder="Ej.: 12,5"
              hint="Use coma para los decimales."
              error={errors.value?.message}
              className="max-w-xs"
              {...register('value')}
            />
            <Select label="Tipo de precipitación" className="max-w-xs" {...register('precipitationForm')}>
              {Object.entries(FORM_LABEL).map(([k, l]) => (<option key={k} value={k}>{l}</option>))}
            </Select>
          </>
        )}

        {v.status === 'zero' && (
          <label className="flex min-h-12 items-start gap-3 rounded-lg border border-line p-3">
            <input type="checkbox" className="mt-1 size-5 accent-rain-500" {...register('confirmedChecked')} />
            <span>
              <span className="font-semibold">Confirmo que revisé el pluviómetro y no tenía agua.</span>
              <span className="block text-sm text-muted">"0 mm" no es lo mismo que "no pude revisar".</span>
              {errors.confirmedChecked && <span role="alert" className="block text-sm font-medium text-red-700">{errors.confirmedChecked.message}</span>}
            </span>
          </label>
        )}

        {v.status === 'trace' && <Alert tone="info">Una traza se registra sin cantidad. No se convierte en 0 mm ni en un número.</Alert>}

        {v.status === 'snow' && (
          <>
            <Alert tone="info">
              Un pluviómetro artesanal no mide bien la nieve. <strong>No escriba un valor estimado.</strong> Solo indique milímetros si derritió la nieve recogida y midió el agua resultante.
            </Alert>
            <label className="flex min-h-12 items-center gap-3 rounded-lg border border-line p-3">
              <input type="checkbox" className="size-5 accent-rain-500" {...register('snowMelted')} />
              <span className="font-semibold">Derretí la nieve y medí el agua</span>
            </label>
            {v.snowMelted && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Equivalente en agua (mm)" inputMode="decimal" placeholder="Ej.: 4,2" error={errors.value?.message} {...register('value')} />
                <TextareaField label="¿Cómo lo hizo?" placeholder="Ej.: dejé el recipiente bajo techo hasta derretir y medí con la regla" error={errors.snowMeltMethod?.message} {...register('snowMeltMethod')} />
              </div>
            )}
          </>
        )}

        {v.status === 'overflow' && (
          <>
            <Alert tone="info">
              El agua superó la capacidad del recipiente{station?.gauge_capacity_mm ? ` (${formatDecimalCL(station.gauge_capacity_mm, 0)} mm)` : ''}. Se registrará como <strong>límite inferior</strong>: llovió <em>al menos</em> esa cantidad, no exactamente.
            </Alert>
            <TextField
              label="Mínimo estimado en mm (opcional)"
              inputMode="decimal"
              placeholder={station?.gauge_capacity_mm ? `Ej.: ${formatDecimalCL(station.gauge_capacity_mm, 0)}` : 'Ej.: 100'}
              hint="Normalmente, la capacidad del recipiente. Déjelo vacío si no tiene fundamento."
              error={errors.estimatedMin?.message}
              className="max-w-xs"
              {...register('estimatedMin')}
            />
          </>
        )}

        {['not_measured', 'instrument_unavailable', 'doubtful'].includes(v.status) && (
          <Alert tone="info">Este registro no tiene valor numérico y no cuenta como 0 mm. Igual es importante: muestra que no hay dato para este período.</Alert>
        )}

        <TextareaField
          label={['instrument_unavailable', 'doubtful'].includes(v.status) ? 'Describa la situación (obligatorio)' : 'Observaciones (opcional)'}
          error={errors.notes?.message}
          maxLength={2000}
          {...register('notes')}
        />
        <PhotoPicker value={photo} onChange={setPhoto} />
      </FormSection>

      <Button type="submit" disabled={mutation.isPending} className="min-h-14 text-base">
        <Save /> Revisar y guardar
      </Button>

      <ConfirmSummary
        open={confirming}
        title="Confirmar medición de precipitación"
        rows={[
          ['Estación', station ? `${station.station_code} · ${station.sector}` : ''],
          ['Período', `${v.periodStart.replace('T', ' ')} → ${v.periodEnd.replace('T', ' ')}`],
          ['Lectura', v.readingAt.replace('T', ' ')],
          ['Estado', statusLabel],
          ['Cantidad', valueText],
          ...(v.notes.trim() ? [['Observaciones', v.notes.trim()] as [string, string]] : []),
          ['Foto', photo ? 'Sí (sin datos de ubicación)' : 'No'],
        ]}
        warnings={warnings}
        busy={mutation.isPending}
        error={submitError}
        onCancel={() => setConfirming(false)}
        onConfirm={() => mutation.mutate(form.getValues())}
      />
    </form>
  );
}

export function RecordPrecipitationPage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <PageHeader title="Registrar precipitación" description="Complete los pasos. Antes de guardar podrá revisar todo." />
        <PrecipitationForm />
      </div>
    </RequireRole>
  );
}
