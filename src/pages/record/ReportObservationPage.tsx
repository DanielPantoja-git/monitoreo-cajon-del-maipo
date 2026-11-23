import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { RequireRole } from '@/components/auth/RequireRole';
import { ConfirmSummary } from '@/components/forms/ConfirmSummary';
import { FormSection } from '@/components/forms/FormSection';
import { OfflineSubmitNotice } from '@/components/forms/OfflineSubmitNotice';
import { PhotoPicker } from '@/components/forms/PhotoPicker';
import { SaveOutcome } from '@/components/forms/SubmitSuccess';
import type { QueueItem } from '@/pwa/offline-storage/queue';
import { saveRecord } from '@/services/offline/saveRecord';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Loading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { TextareaField } from '@/components/ui/textarea-field';
import { OBSERVATION_CATEGORY_LABELS } from '@/constants/labels';
import { useAssignedStations } from '@/hooks/useAssignedStations';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useValidationSettings } from '@/hooks/useValidationSettings';
import { useSession } from '@/services/auth/SessionContext';
import {
  buildObservationRow,
  makeObservationSchema,
  OBSERVATION_CATEGORIES,
  type ObservationFormValues,
} from '@/services/observations/observationForm';
import type { ObservationCategory } from '@/types/domain';
import { utcToChileInput } from '@/utils/datetime';

const defaults = (): ObservationFormValues => ({
  category: '',
  description: '',
  observedAt: utcToChileInput(new Date()),
  stationId: '',
  sector: '',
  locationNote: '',
});

function ObservationForm() {
  const { session } = useSession();
  const { stations, isLoading } = useAssignedStations();
  const online = useOnlineStatus();
  const settings = useValidationSettings();
  const qc = useQueryClient();
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<QueueItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [externalId, setExternalId] = useState(() => crypto.randomUUID());

  const resolver: Resolver<ObservationFormValues> = (values, ctx, opts) =>
    zodResolver(makeObservationSchema({ futureToleranceMin: settings.futureToleranceMin, now: new Date() }))(values, ctx, opts);
  const form = useForm<ObservationFormValues>({ resolver, defaultValues: defaults() });
  const { register, watch, handleSubmit, formState: { errors } } = form;
  const v = watch();
  const station = stations.find((s) => s.id === v.stationId);

  const mutation = useMutation({
    mutationFn: (values: ObservationFormValues) =>
      saveRecord({
        id: externalId,
        kind: 'observation',
        ownerId: session!.user.id,
        stationId: values.stationId || null,
        row: buildObservationRow(values, { externalId, now: new Date() }),
        photo,
        summary: `Observación · ${values.category ? OBSERVATION_CATEGORY_LABELS[values.category as ObservationCategory] : ''} · ${values.observedAt.replace('T', ' ')}`,
      }),
    onSuccess: (r) => {
      setDone(r);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['my-observations'] });
    },
    onError: () => setSubmitError('No fue posible guardar en el teléfono. Intente nuevamente.'),
  });

  if (isLoading) return <Loading />;
  if (done)
    return (
      <SaveOutcome
        item={done}
        sentTitle="Reporte enviado"
        detail="Quedó PENDIENTE DE REVISIÓN: la administración lo revisará antes de publicarlo"
        onAnother={() => {
          setDone(null);
          setPhoto(null);
          setExternalId(crypto.randomUUID());
          form.reset(defaults());
        }}
      />
    );

  return (
    <form onSubmit={handleSubmit(() => { setSubmitError(null); setConfirming(true); })} noValidate className="flex flex-col gap-5">
      {!online && <OfflineSubmitNotice />}
      <Alert tone="info">
        Describa solo lo que observó directamente. Los reportes no son alertas oficiales: ante una emergencia, siga las indicaciones de las autoridades.
      </Alert>
      <FormSection step={1} title="¿Qué observó?">
        <Select label="Tipo de observación" {...register('category')}>
          <option value="">Seleccione un tipo…</option>
          {OBSERVATION_CATEGORIES.map((c) => (<option key={c} value={c}>{OBSERVATION_CATEGORY_LABELS[c]}</option>))}
        </Select>
        {errors.category && <p role="alert" className="-mt-2 text-sm font-medium text-red-700">{errors.category.message}</p>}
        <TextareaField label="Descripción" placeholder="Describa lo observado: qué, dónde y cuánto." maxLength={2000} error={errors.description?.message} {...register('description')} />
        <TextField label="¿Cuándo lo observó?" type="datetime-local" className="max-w-xs" error={errors.observedAt?.message} {...register('observedAt')} />
      </FormSection>
      <FormSection step={2} title="¿Dónde?" hint="No indique direcciones exactas de viviendas.">
        <Select label="Estación cercana (opcional)" {...register('stationId')}>
          <option value="">Ninguna / otro lugar</option>
          {stations.map((s) => (<option key={s.id} value={s.id}>{s.station_code} · {s.sector}</option>))}
        </Select>
        {!v.stationId && (
          <TextField label="Sector o localidad" placeholder="Ej.: El Manzano" error={errors.sector?.message} {...register('sector')} />
        )}
        <TextField label="Referencia del lugar (opcional)" placeholder="Ej.: camino al Volcán, km 12" error={errors.locationNote?.message} {...register('locationNote')} />
      </FormSection>
      <FormSection step={3} title="Fotografía">
        <PhotoPicker value={photo} onChange={setPhoto} />
      </FormSection>
      <Button type="submit" disabled={mutation.isPending} className="min-h-14 text-base"><Send /> Revisar y enviar</Button>
      <ConfirmSummary
        open={confirming}
        title="Confirmar reporte"
        rows={[
          ['Tipo', v.category ? OBSERVATION_CATEGORY_LABELS[v.category as ObservationCategory] : ''],
          ['Descripción', v.description.trim()],
          ['Cuándo', v.observedAt.replace('T', ' ')],
          ['Dónde', station ? `${station.station_code} · ${station.sector}` : v.sector],
          ['Foto', photo ? 'Sí (sin datos de ubicación)' : 'No'],
        ]}
        warnings={['El reporte quedará pendiente de revisión y no será público hasta que la administración lo revise.']}
        busy={mutation.isPending}
        error={submitError}
        onCancel={() => setConfirming(false)}
        onConfirm={() => mutation.mutate(form.getValues())}
      />
    </form>
  );
}

export function ReportObservationPage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <PageHeader title="Reportar observación" description="Comparta información relevante del terreno en la comuna." />
        <ObservationForm />
      </div>
    </RequireRole>
  );
}
