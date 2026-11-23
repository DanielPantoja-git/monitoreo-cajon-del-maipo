import { CloudRain, Thermometer, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { MeasurementValue } from '@/components/dashboard/MeasurementValue';
import { QualityBadges, SourceBadge } from '@/components/dashboard/RecordBadges';
import { LATE_ENTRY_THRESHOLD_HOURS } from '@/constants/app';
import type { Measurement, Station } from '@/types/domain';
import { describeDelay, formatChile, formatInterval, hoursBetween } from '@/utils/datetime';

export function DelayBadge({ m }: { m: Measurement }) {
  const h = hoursBetween(m.periodEnd ?? m.measuredAt, m.receivedAtServer);
  if (h < LATE_ENTRY_THRESHOLD_HOURS) return null;
  return (
    <Badge tone="warn" title="Diferencia entre la medición y la recepción en el servidor">
      <Timer /> Recibido {describeDelay(h)} después
    </Badge>
  );
}

export function MeasurementsTable({
  rows,
  stations,
  showInterval = true,
}: {
  rows: Measurement[];
  stations: readonly Station[];
  showInterval?: boolean;
}) {
  const stationName = (id: string) => stations.find((s) => s.id === id)?.sector ?? '—';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line text-xs uppercase tracking-wide text-muted">
          <tr>
            <th className="py-2 pr-3 font-semibold">Fecha medición</th>
            <th className="py-2 pr-3 font-semibold">Estación</th>
            <th className="py-2 pr-3 font-semibold">Valor</th>
            <th className="py-2 pr-3 font-semibold">Origen</th>
            <th className="py-2 font-semibold">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((m) => (
            <tr key={m.id} className="align-top">
              <td className="py-2.5 pr-3">
                <span className="whitespace-nowrap font-medium text-ink">{formatChile(m.measuredAt)}</span>
                {showInterval && m.periodStart && m.periodEnd && (
                  <span className="block text-xs text-muted">Intervalo {formatInterval(m.periodStart, m.periodEnd)}</span>
                )}
              </td>
              <td className="py-2.5 pr-3">{stationName(m.stationId)}</td>
              <td className="py-2.5 pr-3">
                <span className="flex items-center gap-1.5 font-semibold">
                  {m.variableType === 'precipitation' ? (
                    <CloudRain className="size-4 text-rain-500" aria-label="Precipitación" />
                  ) : (
                    <Thermometer className="size-4 text-temp-500" aria-label="Temperatura" />
                  )}
                  <MeasurementValue m={m} />
                </span>
              </td>
              <td className="py-2.5 pr-3">
                <SourceBadge source={m.source} deviceCode={m.deviceCode} />
              </td>
              <td className="py-2.5">
                <div className="flex flex-wrap gap-1">
                  <QualityBadges m={m} />
                  <DelayBadge m={m} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
