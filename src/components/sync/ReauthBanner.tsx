import { LogIn } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useSyncQueue } from '@/hooks/useSyncQueue';

/**
 * Si la sesión venció y quedan registros en el teléfono, se pide ingresar
 * de nuevo. Los registros NO se borran (PROMPT §4.5, §8.5).
 */
export function ReauthBanner() {
  const { hasSession, pendingCount } = useSyncQueue();
  const online = useOnlineStatus();
  if (hasSession || pendingCount === 0) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-warn-100 bg-warn-50 p-4 text-sm text-warn-700">
      <p className="flex-1">
        Tiene <strong>{pendingCount} registro(s) guardado(s) en este teléfono</strong> sin enviar. Su sesión expiró:
        {online ? ' ingrese nuevamente con la misma cuenta para enviarlos.' : ' cuando tenga señal, ingrese nuevamente para enviarlos.'} No se perderán.
      </p>
      {online && (
        <Link to="/ingresar?siguiente=/pendientes" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-navy-900 px-4 font-semibold text-white">
          <LogIn className="size-4" /> Ingresar
        </Link>
      )}
    </div>
  );
}
