import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/services/supabase/client';

export interface ValidationSettings {
  precipitationMaxMm: number;
  temperatureMin: number;
  temperatureMax: number;
  futureToleranceMin: number;
}

export const DEFAULT_VALIDATION: ValidationSettings = {
  precipitationMaxMm: 300,
  temperatureMin: -30,
  temperatureMax: 45,
  futureToleranceMin: 10,
};

/** Los mismos rangos que usa el servidor (system_settings), con valores por defecto offline. */
export function useValidationSettings(): ValidationSettings {
  const { data } = useQuery({
    queryKey: ['system-settings'],
    enabled: Boolean(supabase),
    staleTime: 60 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase!.from('system_settings').select('key, value');
      if (error) throw error;
      const get = (k: string, d: number) => {
        const v = Number(data.find((r) => r.key === k)?.value);
        return Number.isFinite(v) ? v : d;
      };
      return {
        precipitationMaxMm: get('validation.precipitation_mm_max', DEFAULT_VALIDATION.precipitationMaxMm),
        temperatureMin: get('validation.temperature_c_min', DEFAULT_VALIDATION.temperatureMin),
        temperatureMax: get('validation.temperature_c_max', DEFAULT_VALIDATION.temperatureMax),
        futureToleranceMin: get('validation.future_tolerance_minutes', DEFAULT_VALIDATION.futureToleranceMin),
      };
    },
  });
  return data ?? DEFAULT_VALIDATION;
}
