import { useQuery } from '@tanstack/react-query';
import { useSession } from '@/services/auth/SessionContext';
import { getMyStations } from '@/services/stations/stationsService';

/** Solo estaciones con asignación ACTIVA (donde la persona puede registrar). */
export function useAssignedStations() {
  const { session } = useSession();
  const q = useQuery({
    queryKey: ['my-stations', session?.user.id],
    queryFn: getMyStations,
    enabled: Boolean(session),
    staleTime: 10 * 60_000,
  });
  return { ...q, stations: (q.data ?? []).filter((s) => s.assigned_at && s.is_active) };
}
