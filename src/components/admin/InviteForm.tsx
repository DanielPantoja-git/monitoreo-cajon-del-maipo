import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { inviteSchema, type InviteInput } from '@/schemas/auth';
import { adminErrorMessage, inviteObserver } from '@/services/admin/adminService';

interface StationOption {
  id: string;
  station_code: string;
  sector: string;
  is_active: boolean;
  is_simulated: boolean;
}

export function InviteForm({ stations }: { stations: StationOption[] }) {
  const qc = useQueryClient();
  const [result, setResult] = useState<{ tone: 'success' | 'warn' | 'error'; text: string } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteInput>({ resolver: zodResolver(inviteSchema), defaultValues: { station_ids: [] } });

  const mutation = useMutation({
    mutationFn: inviteObserver,
    onSuccess: (data, vars) => {
      setResult(
        data.warning
          ? { tone: 'warn', text: data.warning }
          : { tone: 'success', text: `Invitación enviada a ${vars.email}. La persona recibirá un enlace para definir su contraseña.` },
      );
      reset({ email: '', full_name: '', station_ids: [] });
      void qc.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (e) => setResult({ tone: 'error', text: adminErrorMessage(e) }),
  });

  const onSubmit = (v: InviteInput) => {
    setResult(null);
    mutation.mutate({ email: v.email, full_name: v.full_name || undefined, station_ids: v.station_ids });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Correo del observador" type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
        <TextField label="Nombre (opcional)" autoComplete="off" error={errors.full_name?.message} {...register('full_name')} />
      </div>
      <fieldset>
        <legend className="text-sm font-semibold">Estaciones asignadas</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {stations
            .filter((s) => s.is_active)
            .map((s) => (
              <label key={s.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 hover:bg-surface">
                <input type="checkbox" value={s.id} className="size-5 accent-rain-500" {...register('station_ids')} />
                <span>
                  <strong>{s.station_code}</strong> · {s.sector}
                  {s.is_simulated && <span className="ml-1 text-xs text-sim-700">(simulada)</span>}
                </span>
              </label>
            ))}
        </div>
        {errors.station_ids && (
          <p role="alert" className="mt-1 text-sm font-medium text-red-700">
            {errors.station_ids.message}
          </p>
        )}
      </fieldset>
      <Button type="submit" disabled={mutation.isPending} className="self-start">
        <Send /> {mutation.isPending ? 'Enviando…' : 'Enviar invitación'}
      </Button>
    </form>
  );
}
