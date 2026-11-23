import { Loader2 } from 'lucide-react';

export function Loading({ label = 'Cargando información…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="size-5 animate-spin" /> {label}
    </div>
  );
}

export function LoadError({ message }: { message?: string }) {
  return (
    <div role="alert" className="rounded-xl border border-warn-100 bg-warn-50 p-4 text-warn-700">
      No fue posible cargar la información. {message ?? 'Intente nuevamente en unos minutos.'}
    </div>
  );
}
