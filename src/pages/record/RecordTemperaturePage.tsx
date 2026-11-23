import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, Thermometer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { RequireRole } from '@/components/auth/RequireRole';
import { ConfirmSummary } from '@/components/forms/ConfirmSummary';
import { FormSection } from '@/components/forms/FormSection';
import { OfflineSubmitNotice } from '@/components/forms/OfflineSubmitNotice';
import { SaveOutcome } from '@/components/forms/SubmitSuccess';
import type { QueueItem } from '@/pwa/offline-storage/queue';
import { useSession } from '@/services/auth/SessionContext';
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
  buildTemperatureRow,
  makeTemperatureSchema,
  SENSOR_CONDITIONS,
  temperatureWarnings,
  type TemperatureFormValues,
} from '@/services/measurements/temperatureForm';
import { utcToChileInput } from '@/utils/datetime';
import { formatDecimalCL, parseDecimalCL } from '@/utils/number';

const defaults = (stationId: string): TemperatureFormValues => ({
  stationId,
  measuredAt: utcToChileInput(new Date()),
  value: '',
  instrumentType: '',
  sensorCondition: '',
  notes: '',
});

function TemperatureForm() {
  const { session } = useSession();
  const { stations, isLoading, isError } = useAssignedStations();
  const [params] = useSearchParams();
  const online = useOnlineStatus();
  const settings = useValidationSettings();
  const qc = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<QueueItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [externalId, setExternalId] = useState(() => crypto.randomUUID());

  const resolver: Resolver<TemperatureFormValues> = (values, ctx, opts) =>
    zodResolver(makeTemperatureSchema({ futureToleranceMin: settings.futureToleranceMin, now: new Date() }))(values, ctx, opts);
  const form = useForm<TemperatureFormValues>({ resolver, defaultValues: defaults('') });
  const { register, watch, setValue, handleSubmit, formState: { errors } } = form;
  const v = watch();
  const station = stations.find((s) => s.id === v.stationId);

  useEffect(() => {
    if (!v.stationId && stations.length) {
      const wanted = params.get('estacion');
      setValue('stationId', stations.find((s) => s.id === wanted)?.id ?? stations[0].id);
    }
  }, [stations, params, v.stationId, setValue]);

  const mutation = useMutation({
    mutationFn: (values: TemperatureFormValues) =>
      saveRecord({
        id: externalId,
        kind: 'measurement',
        ownerId: session!.user.id,
        stationId: values.stationId,
        row: buildTemperatureRow(values, { externalId, now: new Date() }),
        photo: null,
        summary: `Temperatura · ${stations.find((s) => s.id === values.stationId)?.sector ?? ''} · ${values.value} °C · ${values.measuredAt.replace('T', ' ')}`,
      }),
    onSuccess: (r) => {
      setResult(r);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['my-measurements'] });
    },
    onError: () => setSubmitError('No fue posible guardar en el teléfono. Intente nuevamente.'),
  });

  if (isLoading) return <Loading />;
  if (isError) return <LoadError />;
  if (!stations.length)
    return <Card><EmptyState icon={Thermometer} title="No tiene estaciones asignadas" /></Card>;

  if (result)
    return (
      <SaveOutcome
        item={result}
        sentTitle="Temperatura guardada y enviada"
        detail={`${station?.sector ?? ''} · ${formatDecimalCL(parseDecimalCL(v.value) ?? 0)} °C`}
        onAnother={() => {
          setResult(null);
          setExternalId(crypto.randomUUID());
          form.reset({ ...defaults(v.stationId), instrumentType: v.instrumentType, sensorCondition: v.sensorCondition });
        }}
      />
    );

  const warnings = temperatureWarnings(v, { min: settings.temperatureMin, max: settings.temperatureMax });

  return (
    <form onSubmit={handleSubmit(() => { setSubmitError(null); setConfirming(true); })} noValidate className="flex flex-col gap-5">
      {!online && <OfflineSubmitNotice />}
      <FormSection step={1} title="Medición">
        <Select label="Estación" {...register('stationId')}>
          {stations.map((s) => (<option key={s.id} value={s.id}>{s.station_code} · {s.sector}</option>))}
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Temperatura (°C)" inputMode="decimal" placeholder="Ej.: 11,8 o -2,5" hint="Use coma para los decimales. Los valores bajo cero llevan signo menos." error={errors.value?.message} {...register('value')} />
          <TextField label="Fecha y hora de la medición" type="datetime-local" error={errors.measuredAt?.message} {...register('measuredAt')} />
        </div>
      </FormSection>
      <FormSection step={2} title="Instrumento" hint="Así se sabe si la medición corresponde a temperatura del aire.">
        <fieldset>
          <legend className="text-sm font-semibold">¿Dónde está el termómetro?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(SENSOR_CONDITIONS).map(([k, label]) => (
              <label key={k} className="flex min-h-12 items-center gap-3 rounded-lg border border-line px-3 hover:bg-surface has-[:checked]:border-rain-500 has-[:checked]:bg-rain-50">
                <input type="radio" value={k} className="size-5 accent-rain-500" {...register('sensorCondition')} />
                {label}
              </label>
            ))}
          </div>
          {errors.sensorCondition && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{errors.sensorCondition.message}</p>}
        </fieldset>
        {v.sensorCondition === 'sol' && <Alert tone="warn">Un termómetro al sol marca más que la temperatura del aire. Si puede, muévalo a la sombra o a un abrigo ventilado.</Alert>}
        <TextField label="Tipo de termómetro (opcional)" placeholder="Ej.: digital, de mercurio, máxima y mínima" {...register('instrumentType')} />
        <TextareaField label="Observaciones (opcional)" maxLength={2000} {...register('notes')} />
      </FormSection>
      <Button type="submit" disabled={mutation.isPending} className="min-h-14 text-base"><Save /> Revisar y guardar</Button>
      <ConfirmSummary
        open={confirming}
        title="Confirmar temperatura"
        rows={[
          ['Estación', station ? `${station.station_code} · ${station.sector}` : ''],
          ['Temperatura', `${formatDecimalCL(parseDecimalCL(v.value) ?? 0)} °C`],
          ['Fecha y hora', v.measuredAt.replace('T', ' ')],
          ['Termómetro', v.sensorCondition ? SENSOR_CONDITIONS[v.sensorCondition] : ''],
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

export function RecordTemperaturePage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <PageHeader title="Registrar temperatura" />
        <TemperatureForm />
      </div>
    </RequireRole>
  );
}
