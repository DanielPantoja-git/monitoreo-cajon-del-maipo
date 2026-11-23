import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PasswordField, TextField } from '@/components/ui/field';
import { Loading } from '@/components/ui/loading';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { loginSchema, type LoginInput } from '@/schemas/auth';
import { signIn, signOut } from '@/services/auth/authService';
import { useSession } from '@/services/auth/SessionContext';
import { isSupabaseConfigured, supabase } from '@/services/supabase/client';
import { authErrorMessage } from '@/utils/authErrors';

/** Solo rutas internas (evita redirecciones abiertas). */
function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/mis-estaciones';
}

export function LoginPage() {
  const { isAuthenticated, isDisabled, loading, refreshProfile } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const online = useOnlineStatus();
  const [error, setError] = useState<string | null>(null);
  const next = safeNext(params.get('siguiente'));

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  if (loading) return <Loading />;
  if (isAuthenticated && !isDisabled) return <Navigate to={next} replace />;

  const onSubmit = async (values: LoginInput) => {
    setError(null);
    try {
      const { user } = await signIn(values.email, values.password);
      // Verificar estado de la cuenta antes de continuar.
      const { data: profile } = await supabase!
        .from('profiles')
        .select('account_status')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.account_status === 'disabled') {
        await signOut();
        setError('Su cuenta está desactivada. Contacte a la administración.');
        return;
      }
      await refreshProfile();
      navigate(next, { replace: true });
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  return (
    <AuthCard
      title="Ingresar"
      description="Acceso para observadores comunitarios y administración. Para consultar datos no necesita cuenta."
    >
      {!isSupabaseConfigured ? (
        <Alert tone="warn">El servidor no está configurado en esta instalación.</Alert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {!online && <Alert tone="warn">Sin conexión. Para ingresar por primera vez necesita internet.</Alert>}
          {error && <Alert tone="error">{error}</Alert>}
          <TextField
            label="Correo electrónico"
            type="email"
            autoComplete="username"
            inputMode="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <PasswordField
            label="Contraseña"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" disabled={isSubmitting} className="min-h-12 text-base">
            <LogIn /> {isSubmitting ? 'Ingresando…' : 'Ingresar'}
          </Button>
          <Link to="/recuperar-contrasena" className="text-center text-sm font-semibold text-rain-600 hover:underline">
            ¿Olvidó su contraseña?
          </Link>
        </form>
      )}
      <p className="mt-5 flex gap-2 rounded-lg bg-surface p-3 text-sm text-muted">
        <MailCheck className="size-5 shrink-0 text-rain-500" />
        Las cuentas se crean solo por invitación de la administración. Su sesión se mantendrá abierta en este dispositivo, incluso sin señal.
      </p>
    </AuthCard>
  );
}
