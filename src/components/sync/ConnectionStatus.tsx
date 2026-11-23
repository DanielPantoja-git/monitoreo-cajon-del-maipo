import { CloudOff, Wifi, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { onSyncReport } from '@/pwa/synchronization/runner';

/**
 * Estado de conexión. navigator.onLine solo dice si el teléfono tiene red,
 * no si el servidor responde (en zonas de montaña es común tener "señal" sin
 * datos). Por eso también se considera el resultado del último envío.
 */
export function ConnectionStatus() {
  const online = useOnlineStatus();
  const [serverUnreachable, setServerUnreachable] = useState(false);

  useEffect(() => {
    const off = onSyncReport((r) => {
      if (r.stoppedBy === 'network') setServerUnreachable(true);
      else if (r.stoppedBy === null) setServerUnreachable(false);
    });
    return () => {
      off();
    };
  }, []);
  useEffect(() => {
    if (!online) setServerUnreachable(false);
  }, [online]);

  if (!online)
    return (
      <Badge tone="warn" role="status">
        <WifiOff /> Sin conexión
      </Badge>
    );
  if (serverUnreachable)
    return (
      <Badge tone="warn" role="status" title="El teléfono tiene red, pero el servidor no responde">
        <CloudOff /> Sin conexión al servidor
      </Badge>
    );
  return (
    <Badge tone="ok" className="hidden sm:inline-flex">
      <Wifi /> En línea
    </Badge>
  );
}
