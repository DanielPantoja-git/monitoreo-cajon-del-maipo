import { Loader2 } from 'lucide-react';
import { isSupabaseConfigured } from '@/services/supabase/client';

export function Loading({ label = 'Cargando información…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="size-5 animate-spin" /> {label}
    </div>
  );
}

export function LoadError({ message }: { message?: string }) {
  // Error de instalación (no del usuario): el sitio se compiló sin las variables de Supabase.
  if (!isSupabaseConfigured) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
        <strong>El sitio no está conectado al servidor de datos.</strong> Se compiló sin las variables
        <code className="mx-1">VITE_SUPABASE_URL</code> y <code className="mx-1">VITE_SUPABASE_ANON_KEY</code>.
        Deben configurarse como <em>variables de compilación</em> (ver docs/DEPLOYMENT.md).
      </div>
    );
  }
  return (
    <div role="alert" className="rounded-xl border border-warn-100 bg-warn-50 p-4 text-warn-700">
      No fue posible cargar la información. {message ?? 'Intente nuevamente en unos minutos.'}
    </div>
  );
}
