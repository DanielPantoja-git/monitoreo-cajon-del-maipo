import { Select } from '@/components/ui/select';
import type { MeasurementFilters } from '@/services/measurements/repository';
import type { Station } from '@/types/domain';

export function FiltersBar({
  value,
  onChange,
  stations,
  show = { days: true, station: true, variable: true, source: true },
  dayOptions = [7, 14, 30],
}: {
  value: MeasurementFilters;
  onChange: (v: MeasurementFilters) => void;
  stations: readonly Station[];
  show?: Partial<Record<'days' | 'station' | 'variable' | 'source', boolean>>;
  dayOptions?: number[];
}) {
  const set = <K extends keyof MeasurementFilters>(k: K, v: MeasurementFilters[K]) =>
    onChange({ ...value, [k]: v });

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" role="group" aria-label="Filtros">
      {show.days && (
        <Select label="Período" value={value.days} onChange={(e) => set('days', Number(e.target.value))}>
          {dayOptions.map((d) => (
            <option key={d} value={d}>
              {d === 365 ? 'Último año' : `Últimos ${d} días`}
            </option>
          ))}
        </Select>
      )}
      {show.station && (
        <Select label="Estación" value={value.stationId} onChange={(e) => set('stationId', e.target.value)}>
          <option value="all">Todas las estaciones</option>
          {stations.map((s) => (
            <option key={s.id} value={s.id}>
              {s.sector} ({s.code})
            </option>
          ))}
        </Select>
      )}
      {show.variable && (
        <Select
          label="Variable"
          value={value.variable}
          onChange={(e) => set('variable', e.target.value as MeasurementFilters['variable'])}
        >
          <option value="all">Todas</option>
          <option value="precipitation">Precipitación</option>
          <option value="temperature">Temperatura</option>
        </Select>
      )}
      {show.source && (
        <Select
          label="Origen"
          value={value.source}
          onChange={(e) => set('source', e.target.value as MeasurementFilters['source'])}
        >
          <option value="real">Solo datos reales</option>
          <option value="all">Todos (incluye simulados)</option>
          <option value="community">Comunidad</option>
          <option value="automatic">Automático</option>
          <option value="simulated">Simulado</option>
        </Select>
      )}
    </div>
  );
}
