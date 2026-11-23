import { CheckCircle2, ClipboardList, Plus, Smartphone, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { QueueItem } from '@/pwa/offline-storage/queue';

const VARIANT = {
  sent: { Icon: CheckCircle2, cls: 'text-ok-500' },
  saved: { Icon: Smartphone, cls: 'text-rain-500' },
  warn: { Icon: TriangleAlert, cls: 'text-warn-700' },
} as const;

export function SubmitSuccess({
  title,
  detail,
  note,
  variant = 'sent',
  onAnother,
}: {
  title: string;
  detail: string;
  note?: string | null;
  variant?: keyof typeof VARIANT;
  onAnother: () => void;
}) {
  const { Icon, cls } = VARIANT[variant];
  return (
    <Card className="mx-auto flex w-full max-w-lg flex-col items-center gap-3 p-6 text-center">
      <Icon className={`size-14 ${cls}`} />
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-muted">{detail}</p>
      {note && <Alert tone="warn" className="text-left">{note}</Alert>}
      <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
        <Button onClick={onAnother} className="min-h-12"><Plus /> Registrar otro</Button>
        <Button asChild variant="outline" className="min-h-12">
          <Link to={variant === 'sent' ? '/mis-estaciones' : '/pendientes'}><ClipboardList /> {variant === 'sent' ? 'Ver mis registros' : 'Ver registros del teléfono'}</Link>
        </Button>
      </div>
    </Card>
  );
}

/** Resultado de guardar un registro según lo que pasó con el envío. */
export function SaveOutcome({ item, detail, onAnother, sentTitle }: { item: QueueItem; detail: string; onAnother: () => void; sentTitle: string }) {
  if (item.status === 'synced')
    return (
      <SubmitSuccess
        title={sentTitle}
        detail={detail}
        note={item.serverNote ? `Quedó marcado para revisión: ${item.serverNote}` : null}
        onAnother={onAnother}
      />
    );
  if (item.status === 'needs_review')
    return (
      <SubmitSuccess
        variant="warn"
        title="El servidor no aceptó el registro"
        detail="Quedó guardado en este teléfono para que la administración lo revise. No se perdió."
        note={item.lastError ? `Motivo: ${item.lastError}` : null}
        onAnother={onAnother}
      />
    );
  return (
    <SubmitSuccess
      variant="saved"
      title="Guardado en este teléfono"
      detail={`${detail}. Se enviará automáticamente cuando haya señal. Puede cerrar la aplicación: no se perderá.`}
      note={item.status === 'error' && item.lastError ? `El envío falló y se reintentará: ${item.lastError}` : null}
      onAnother={onAnother}
    />
  );
}
