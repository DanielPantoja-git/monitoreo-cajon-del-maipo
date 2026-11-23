import { useQuery } from '@tanstack/react-query';
import { fetchPublicDataset } from '@/services/measurements/repository';

export function usePublicData() {
  return useQuery({
    queryKey: ['public-dataset'],
    queryFn: fetchPublicDataset,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
  });
}
