import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './button';
import { Alert } from './alert';

/**
 * Diálogo de confirmación que exige un motivo (las acciones administrativas
 * quedan en la bitácora con su motivo). Accesible: foco inicial, Escape cierra.
 */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
  /** Opciones adicionales (p. ej., publicar la foto). */
  children?: ReactNode;
}) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('');
    setError(null);
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const submit = async () => {
    if (reason.trim().length < 3) {
      setError('Indique el motivo (mínimo 3 caracteres).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible completar la acción.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id={`${id}-t`} className="text-lg font-bold">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <label htmlFor={`${id}-r`} className="mt-4 block text-sm font-semibold">
          Motivo (quedará registrado en la bitácora)
        </label>
        <textarea
          id={`${id}-r`}
          ref={ref}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          maxLength={500}
          className="mt-1.5 w-full rounded-lg border border-line p-3 text-base"
        />
        {error && (
          <Alert tone="error" className="mt-3">
            {error}
          </Alert>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            onClick={submit}
            disabled={busy}
            className={destructive ? 'bg-red-700 hover:bg-red-800' : undefined}
          >
            {busy ? 'Guardando…' : confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
