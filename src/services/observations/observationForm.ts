import { z } from 'zod';
import type { TablesInsert } from '@/types/database.types';
import type { ObservationCategory } from '@/types/domain';
import { chileInputToUtc } from '@/utils/datetime';

export const OBSERVATION_CATEGORIES: ObservationCategory[] = [
  'river_flow_increase', 'landslide', 'rockfall', 'water_accumulation',
  'road_damage', 'connectivity_issue', 'hail', 'snow', 'other',
];

export interface ObservationFormValues {
  category: ObservationCategory | '';
  description: string;
  observedAt: string;
  stationId: string; // '' = sin estación (indicar sector)
  sector: string;
  locationNote: string;
}

export function makeObservationSchema(limits: { futureToleranceMin: number; now: Date }) {
  return z
    .object({
      category: z.enum(['', 'river_flow_increase', 'landslide', 'rockfall', 'water_accumulation', 'road_damage', 'connectivity_issue', 'hail', 'snow', 'other']),
      description: z.string(),
      observedAt: z.string(),
      stationId: z.string(),
      sector: z.string().max(80),
      locationNote: z.string().max(200, 'Máximo 200 caracteres'),
    })
    .superRefine((v, ctx) => {
      const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!OBSERVATION_CATEGORIES.includes(v.category as ObservationCategory)) issue('category', 'Seleccione un tipo');
      if (v.description.trim().length < 10) issue('description', 'Describa lo observado (al menos 10 caracteres)');
      if (v.description.length > 2000) issue('description', 'Máximo 2000 caracteres');
      const at = chileInputToUtc(v.observedAt);
      if (!at) issue('observedAt', 'Indique cuándo lo observó');
      else if (at.getTime() > limits.now.getTime() + limits.futureToleranceMin * 60_000)
        issue('observedAt', 'La hora está en el futuro');
      if (!v.stationId && v.sector.trim().length < 2) issue('sector', 'Indique el sector o elija una estación');
    });
}

export function buildObservationRow(
  v: ObservationFormValues,
  opts: { externalId: string; now: Date; photoPath?: string | null },
): TablesInsert<'observations'> {
  return {
    category: v.category as ObservationCategory,
    description: v.description.trim(),
    observed_at: chileInputToUtc(v.observedAt)!.toISOString(),
    entered_at_client: opts.now.toISOString(),
    station_id: v.stationId || null,
    sector: v.stationId ? null : v.sector.trim(),
    location_note: v.locationNote.trim() || null,
    external_id: opts.externalId,
    photo_path: opts.photoPath ?? null,
  };
}
