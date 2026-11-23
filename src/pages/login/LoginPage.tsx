import { KeyRound, MailCheck, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export function LoginPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <PageHeader title="Ingresar" description="Acceso para observadores comunitarios y administración." />
      <Card>
        <CardHeader>
          <CardTitle>El inicio de sesión estará disponible en la Fase 3</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="flex gap-3">
            <MailCheck className="size-5 shrink-0 text-rain-500" />
            Las cuentas se crean solo por invitación de la administración. No existe registro libre.
          </p>
          <p className="flex gap-3">
            <KeyRound className="size-5 shrink-0 text-rain-500" />
            Al recibir la invitación, usted definirá su contraseña y quedará asociado a sus estaciones.
          </p>
          <p className="flex gap-3">
            <ShieldCheck className="size-5 shrink-0 text-rain-500" />
            La sesión se mantendrá abierta en su teléfono para no pedir la contraseña en cada uso, incluso sin señal.
          </p>
          <p className="rounded-lg bg-surface p-3 text-muted">
            Sin iniciar sesión puede consultar el panel, los gráficos, el historial y el mapa.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
