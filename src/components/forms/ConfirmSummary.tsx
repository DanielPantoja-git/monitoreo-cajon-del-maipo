import { useEffect, useId } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** Confirmación antes de guardar (PROMPT §21): resumen legible de lo que se enviará. */
export function ConfirmSummary({
  open,
  title,
  rows,
  warnings,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  rows: [string, string][];
  warnings: string[];
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onCancel();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 p-4 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <h2 id={id} className="text-lg font-bold">{title}</h2>
        <p className="mt-1 text-sm text-muted">Revise que los datos sean correctos antes de guardar.</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg bg-surface p-4 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {warnings.map((w) => (
          <Alert key={w} tone="warn" className="mt-3">{w}</Alert>
        ))}
        {error && <Alert tone="error" className="mt-3">{error}</Alert>}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onCancel} disabled={busy} className="min-h-12">Corregir</Button>
          <Button onClick={onConfirm} disabled={busy} className="min-h-12">{busy ? 'Guardando…' : 'Confirmar y guardar'}</Button>
        </div>
      </div>
    </div>
  );
}
