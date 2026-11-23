import { WifiOff } from 'lucide-react';
import { Alert } from '@/components/ui/alert';

/** Hasta la Fase 6 (cola offline) el envío requiere conexión. Se dice con claridad. */
export function OfflineSubmitNotice() {
  return (
    <Alert tone="warn">
      <span className="flex items-center gap-1.5 font-semibold"><WifiOff className="size-4" /> Sin conexión</span>
      Puede completar el formulario, pero para guardarlo necesita señal. (El guardado sin internet se habilitará próximamente.)
    </Alert>
  );
}
