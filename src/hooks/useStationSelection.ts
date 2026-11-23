import { useState } from 'react';
import type { Station } from '@/types/domain';

/** Selección de UNA estación (las estaciones no se suman entre sí). */
export function useStationSelection(stations: readonly Station[] | undefined) {
  const [picked, setPicked] = useState<string | null>(null);
  const stationId = picked ?? stations?.[0]?.id ?? '';
  return [stationId, setPicked] as const;
}
