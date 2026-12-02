import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/services/auth/SessionContext';
import { getManageableStations } from '@/services/devices/devicesService';

/**
 * ¿Puede la persona gestionar dispositivos? Administración: siempre.
 * Observador: solo si alguna asignación activa tiene "gestiona dispositivos".
 * (Ayuda de navegación; la base vuelve a verificar en cada operación.)
 */
export function useDeviceAccess() {
  const { session, role } = useSession();
  const q = useQuery({
    queryKey: ['manageable-stations', session?.user.id],
    queryFn: getManageableStations,
    enabled: Boolean(session) && role !== 'visitor',
    staleTime: 5 * 60_000,
  });
  const stations = q.data ?? [];
  return { ...q, stations, canManage: role === 'admin' || stations.length > 0 };
}
