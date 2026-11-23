import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PasswordField } from '@/components/ui/field';
import { Loading } from '@/components/ui/loading';
import { PASSWORD_MIN, setPasswordSchema, type SetPasswordInput } from '@/schemas/auth';
import { updatePassword } from '@/services/auth/authService';
import { useSession } from '@/services/auth/SessionContext';
import { authErrorMessage } from '@/utils/authErrors';

/**
 * Destino de los enlaces de INVITACIÓN y de RECUPERACIÓN.
 * Supabase crea la sesión a partir del enlace (detectSessionInUrl) y aquí la
 * persona define su contraseña. Al iniciar sesión por primera vez, la cuenta
 * pasa de "invitada" a "activa" (trigger en la base de datos).
 */
export function SetPasswordPage() {
  const { session, loading, refreshProfile, role } = useSession();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [waited, setWaited] = useState(false);
  const linkError = new URLSearchParams(window.location.hash.slice(1)).get('error_description');

  // Dar tiempo a que el cliente procese el token del enlace.
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetPasswordInput>({ resolver: zodResolver(setPasswordSchema) });

  if (loading || (!session && !waited && !linkError)) return <Loading label="Verificando enlace…" />;

  if (!session) {
    return (
      <AuthCard title="Enlace no válido">
        <Alert tone="error">
          El enlace no es válido o ya expiró. Los enlaces sirven una sola vez y por tiempo limitado.
        </Alert>
        <p className="mt-4 text-sm text-muted">
          Si estaba recuperando su contraseña, solicite un enlace nuevo. Si era una invitación, pida a la administración que la reenvíe.
        </p>
        <Link to="/recuperar-contrasena" className="mt-4 block text-center text-sm font-semibold text-rain-600 hover:underline">
          Solicitar un enlace nuevo
        </Link>
      </AuthCard>
    );
  }

  const onSubmit = async ({ password }: SetPasswordInput) => {
    setError(null);
    try {
      await updatePassword(password);
      await refreshProfile();
      setDone(true);
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  if (done) {
    return (
      <AuthCard title="Contraseña guardada">
        <Alert tone="success">Su contraseña quedó guardada. Ya puede usar la plataforma.</Alert>
        <Button className="mt-4 w-full min-h-12" onClick={() => navigate(role === 'admin' ? '/administracion' : '/mis-estaciones', { replace: true })}>
          Continuar
        </Button>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Defina su contraseña"
      description={`Cuenta: ${session.user.email ?? ''}. Use al menos ${PASSWORD_MIN} caracteres combinando letras y números.`}
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
        {error && <Alert tone="error">{error}</Alert>}
        <PasswordField label="Nueva contraseña" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
        <PasswordField label="Repita la contraseña" autoComplete="new-password" error={errors.confirm?.message} {...register('confirm')} />
        <Button type="submit" disabled={isSubmitting} className="min-h-12 text-base">
          <KeyRound /> {isSubmitting ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </AuthCard>
  );
}
