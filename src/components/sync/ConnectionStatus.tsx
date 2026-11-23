import { Wifi, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { Badge } from '@/components/ui/badge';

export function ConnectionStatus() {
  const online = useOnlineStatus();
  return online ? (
    <Badge tone="ok" className="hidden sm:inline-flex">
      <Wifi /> En línea
    </Badge>
  ) : (
    <Badge tone="warn" role="status">
      <WifiOff /> Sin conexión
    </Badge>
  );
}
