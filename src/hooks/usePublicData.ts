import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchPublicDataset } from '@/services/measurements/repository';

/** Datos públicos centrales para un rango de días (se refrescan cada 10 min). */
export function usePublicData(days = 30) {
  return useQuery({
    queryKey: ['public-dataset', days],
    queryFn: () => fetchPublicDataset(days),
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    placeholderData: keepPreviousData,
  });
}
