import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, LogOut, MonitorSmartphone, Save } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PasswordField, TextField } from '@/components/ui/field';
import { Loading } from '@/components/ui/loading';
import { ROLE_LABELS } from '@/constants/labels';
import { profileNameSchema, setPasswordSchema, type SetPasswordInput } from '@/schemas/auth';
import { signOut, updateMyName, updatePassword } from '@/services/auth/authService';
import { useSession } from '@/services/auth/SessionContext';
import { authErrorMessage } from '@/utils/authErrors';

const STATUS_LABEL = { invited: 'Invitada', active: 'Activa', disabled: 'Desactivada' } as const;

export function AccountPage() {
  const { session, profile, loading, refreshProfile, profileFromCache } = useSession();
  const navigate = useNavigate();
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const nameForm = useForm<z.infer<typeof profileNameSchema>>({
    resolver: zodResolver(profileNameSchema),
    values: { full_name: profile?.full_name ?? '' },
  });
  const pwForm = useForm<SetPasswordInput>({ resolver: zodResolver(setPasswordSchema) });

  if (loading) return <Loading />;
  if (!session) return <Navigate to="/ingresar?siguiente=/mi-cuenta" replace />;

  const saveName = nameForm.handleSubmit(async ({ full_name }) => {
    setMsg(null);
    try {
      await updateMyName(session.user.id, full_name);
      await refreshProfile();
      setMsg({ tone: 'success', text: 'Nombre actualizado.' });
    } catch (e) {
      setMsg({ tone: 'error', text: authErrorMessage(e) });
    }
  });

  const savePassword = pwForm.handleSubmit(async ({ password }) => {
    setMsg(null);
    try {
      await updatePassword(password);
      pwForm.reset();
      setMsg({ tone: 'success', text: 'Contraseña actualizada.' });
    } catch (e) {
      setMsg({ tone: 'error', text: authErrorMessage(e) });
    }
  });

  const doSignOut = async (scope: 'local' | 'global') => {
    try {
      await signOut(scope);
    } finally {
      navigate('/', { replace: true });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <PageHeader title="Mi cuenta" />
      {profileFromCache && <Alert tone="info">Sin conexión: se muestran los datos guardados en este dispositivo.</Alert>}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>Datos de la cuenta</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Correo</dt>
            <dd className="font-medium break-all">{session.user.email}</dd>
            <dt className="text-muted">Rol</dt>
            <dd>{profile ? ROLE_LABELS[profile.role] : '—'}</dd>
            <dt className="text-muted">Estado</dt>
            <dd>
              {profile && (
                <Badge tone={profile.account_status === 'active' ? 'ok' : 'warn'}>{STATUS_LABEL[profile.account_status]}</Badge>
              )}
            </dd>
          </dl>
          <form onSubmit={saveName} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <TextField
              label="Nombre"
              autoComplete="name"
              className="flex-1"
              error={nameForm.formState.errors.full_name?.message}
              {...nameForm.register('full_name')}
            />
            <Button type="submit" variant="outline" disabled={nameForm.formState.isSubmitting}>
              <Save /> Guardar nombre
            </Button>
          </form>
          <p className="text-xs text-muted">Su nombre no se publica en la plataforma.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cambiar contraseña</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={savePassword} noValidate className="flex flex-col gap-4">
            <PasswordField label="Nueva contraseña" autoComplete="new-password" error={pwForm.formState.errors.password?.message} {...pwForm.register('password')} />
            <PasswordField label="Repita la contraseña" autoComplete="new-password" error={pwForm.formState.errors.confirm?.message} {...pwForm.register('confirm')} />
            <Button type="submit" disabled={pwForm.formState.isSubmitting} className="self-start">
              <KeyRound /> Cambiar contraseña
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sesión</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            Su sesión se mantiene abierta en este dispositivo para no pedirle la contraseña cada vez. Ciérrela si el teléfono no es suyo.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => doSignOut('local')}>
              <LogOut /> Cerrar sesión en este dispositivo
            </Button>
            <Button variant="outline" onClick={() => doSignOut('global')}>
              <MonitorSmartphone /> Cerrar sesión en todos mis dispositivos
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
