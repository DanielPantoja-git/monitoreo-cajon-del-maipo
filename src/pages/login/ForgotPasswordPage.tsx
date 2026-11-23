import { zodResolver } from '@hookform/resolvers/zod';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { AuthCard } from '@/components/auth/AuthCard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { forgotSchema, type ForgotInput } from '@/schemas/auth';
import { requestPasswordReset } from '@/services/auth/authService';
import { authErrorMessage, NEUTRAL_RESET_MESSAGE } from '@/utils/authErrors';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotInput>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async ({ email }: ForgotInput) => {
    setError(null);
    try {
      await requestPasswordReset(email);
      setSent(true); // Mismo mensaje exista o no la cuenta.
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  return (
    <AuthCard title="Recuperar contraseña" description="Le enviaremos un enlace para definir una nueva contraseña.">
      {sent ? (
        <Alert tone="success">{NEUTRAL_RESET_MESSAGE}</Alert>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
          {error && <Alert tone="error">{error}</Alert>}
          <TextField label="Correo electrónico" type="email" autoComplete="email" error={errors.email?.message} {...register('email')} />
          <Button type="submit" disabled={isSubmitting} className="min-h-12 text-base">
            <Send /> {isSubmitting ? 'Enviando…' : 'Enviar enlace'}
          </Button>
        </form>
      )}
      <Link to="/ingresar" className="mt-4 block text-center text-sm font-semibold text-rain-600 hover:underline">
        Volver a ingresar
      </Link>
    </AuthCard>
  );
}
