import { WifiOff } from 'lucide-react';
import { Alert } from '@/components/ui/alert';

/** Sin señal se puede registrar igual: queda en el teléfono y se envía después. */
export function OfflineSubmitNotice() {
  return (
    <Alert tone="info">
      <span className="flex items-center gap-1.5 font-semibold"><WifiOff className="size-4" /> Sin conexión</span>
      Puede registrar igual: quedará guardado en este teléfono y se enviará automáticamente cuando vuelva la señal.
    </Alert>
  );
}
