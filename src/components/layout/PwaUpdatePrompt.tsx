import { RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '@/components/ui/button';

/**
 * Registro del Service Worker. Se usa modo "prompt": la app nunca se recarga
 * sola, para no interrumpir a alguien que está llenando un formulario.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  if (!needRefresh && !offlineReady) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-xl bg-navy-900 p-4 text-sm text-white shadow-lg"
    >
      <p className="flex-1">
        {needRefresh
          ? 'Hay una nueva versión disponible.'
          : 'La aplicación ya puede abrirse sin conexión.'}
      </p>
      {needRefresh && (
        <Button size="sm" onClick={() => updateServiceWorker(true)}>
          <RefreshCw /> Actualizar
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        className="text-white hover:bg-white/10"
        onClick={() => {
          setNeedRefresh(false);
          setOfflineReady(false);
        }}
      >
        Cerrar
      </Button>
    </div>
  );
}
