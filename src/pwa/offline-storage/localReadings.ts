import { listByOwner } from './queue';

/** Lecturas de precipitación aún NO confirmadas por el servidor (cola local). */
export async function localUnsyncedPrecipitation(ownerId: string, stationId: string) {
  try {
    return (await listByOwner(ownerId)).filter(
      (i) =>
        i.kind === 'measurement' &&
        i.status !== 'synced' &&
        i.stationId === stationId &&
        (i.row as { variable_type?: string }).variable_type === 'precipitation',
    ).map((i) => ({ periodStart: (i.row as { period_start?: string }).period_start!, periodEnd: (i.row as { period_end?: string }).period_end! }));
  } catch {
    return [];
  }
}
