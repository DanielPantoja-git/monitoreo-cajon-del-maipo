import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CloudRain, Download, MessageSquareText, Search, Thermometer } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { SimulatedNotice } from '@/components/dashboard/SimulatedBanner';
import { FiltersBar } from '@/components/dashboard/FiltersBar';
import { formatMeasurementValue } from '@/components/dashboard/MeasurementValue';
import { ModerationBadge } from '@/components/dashboard/ModerationBadge';
import { QualityBadges, SourceBadge } from '@/components/dashboard/RecordBadges';
import { DelayBadge } from '@/components/tables/MeasurementsTable';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import {
  MODERATION_LABELS,
  OBSERVATION_CATEGORY_LABELS,
  SOURCE_LABELS,
  STATUS_LABELS,
  TIME_QUALITY_LABELS,
  VALIDATION_LABELS,
} from '@/constants/labels';
import { usePublicData } from '@/hooks/usePublicData';
import { applyFilters, DEFAULT_FILTERS, defaultSourceFor, matchesSource, type MeasurementFilters } from '@/services/measurements/repository';
import type { Measurement, Observation } from '@/types/domain';
import { cn } from '@/utils/cn';
import { downloadCsv, toCsv } from '@/utils/csv';
import { formatChile, formatInterval } from '@/utils/datetime';

type Tab = 'all' | 'measurements' | 'observations';
type SortKey = 'date' | 'station' | 'source';

type Row =
  | { kind: 'measurement'; id: string; date: string; station: string; text: string; m: Measurement }
  | { kind: 'observation'; id: string; date: string; station: string; text: string; o: Observation };

const PAGE_SIZE = 15;

export function HistoryPage() {
  const [tab, setTab] = useState<Tab>('all');
  const [filters, setFilters] = useState<MeasurementFilters>({ ...DEFAULT_FILTERS, days: 30 });
  const { data, isLoading, isError, isFetching } = usePublicData(filters.days);
  const [sourceInitialized, setSourceInitialized] = useState(false);
  useEffect(() => {
    if (data && !sourceInitialized) {
      setFilters((f) => ({ ...f, source: defaultSourceFor(data) }));
      setSourceInitialized(true);
    }
  }, [data, sourceInitialized]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'date', dir: 'desc' });
  const [page, setPage] = useState(0);

  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    const sector = (id: string | null) => data.stations.find((s) => s.id === id)?.sector ?? '—';
    const out: Row[] = [];
    if (tab !== 'observations') {
      for (const m of applyFilters(data.measurements, filters)) {
        out.push({
          kind: 'measurement',
          id: m.id,
          date: m.measuredAt,
          station: sector(m.stationId),
          text: `${m.variableType === 'precipitation' ? 'Lluvia' : 'Temperatura'} ${formatMeasurementValue(m)} ${STATUS_LABELS[m.status]}`,
          m,
        });
      }
    }
    if (tab !== 'measurements' && filters.variable === 'all') {
      const from = Date.now() - filters.days * 86_400_000;
      for (const o of data.observations) {
        if (new Date(o.observedAt).getTime() < from) continue;
        if (filters.stationId !== 'all' && o.stationId !== filters.stationId) continue;
        if (!matchesSource(o.source, filters.source)) continue;
        out.push({
          kind: 'observation',
          id: o.id,
          date: o.observedAt,
          station: o.sector,
          text: `${OBSERVATION_CATEGORY_LABELS[o.category]}: ${o.description}`,
          o,
        });
      }
    }
    const q = query.trim().toLowerCase();
    const filtered = q ? out.filter((r) => `${r.text} ${r.station}`.toLowerCase().includes(q)) : out;
    const srcOf = (r: Row) => (r.kind === 'measurement' ? r.m.source : r.o.source);
    const cmp: Record<SortKey, (a: Row, b: Row) => number> = {
      date: (a, b) => a.date.localeCompare(b.date),
      station: (a, b) => a.station.localeCompare(b.station, 'es'),
      source: (a, b) => srcOf(a).localeCompare(srcOf(b)),
    };
    const sign = sort.dir === 'asc' ? 1 : -1;
    return filtered.sort((a, b) => sign * cmp[sort.key](a, b) || b.date.localeCompare(a.date));
  }, [data, tab, filters, query, sort]);

  if (isLoading) return <Loading />;
  if (isError || !data) return <LoadError />;

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  const toggleSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'date' ? 'desc' : 'asc' }));
    setPage(0);
  };

  const exportCsv = () => {
    const headers = [
      'tipo', 'id', 'estacion_sector', 'variable_o_categoria', 'valor', 'unidad', 'estado',
      'inicio_intervalo_chile', 'fin_intervalo_chile', 'fecha_medicion_chile', 'recepcion_servidor_chile',
      'calidad_temporal', 'origen', 'dispositivo', 'validacion', 'limite_inferior_estimado', 'notas',
    ];
    const f = (iso: string | null) => (iso ? formatChile(iso, 'yyyy-MM-dd HH:mm') : '');
    const csvRows = rows.map((r) =>
      r.kind === 'measurement'
        ? [
            'medicion', r.m.id, r.station, r.m.variableType === 'precipitation' ? 'precipitacion' : 'temperatura',
            // Valor numérico solo si existe; los estados no se convierten a número.
            r.m.value === null ? '' : String(r.m.value).replace('.', ','), r.m.unit, STATUS_LABELS[r.m.status],
            f(r.m.periodStart), f(r.m.periodEnd), f(r.m.measuredAt), f(r.m.receivedAtServer),
            TIME_QUALITY_LABELS[r.m.timeQuality], SOURCE_LABELS[r.m.source], r.m.deviceCode ?? '',
            VALIDATION_LABELS[r.m.validationStatus],
            r.m.estimatedMinValue === null ? '' : String(r.m.estimatedMinValue).replace('.', ','), r.m.notes ?? '',
          ]
        : [
            'observacion', r.o.id, r.station, OBSERVATION_CATEGORY_LABELS[r.o.category], '', '',
            MODERATION_LABELS[r.o.moderationStatus], '', '', f(r.o.observedAt), f(r.o.receivedAtServer),
            '', SOURCE_LABELS[r.o.source], '', '', '', r.o.description,
          ],
    );
    downloadCsv(`historial_${formatChile(new Date(), 'yyyy-MM-dd_HHmm')}.csv`, toCsv(headers, csvRows));
  };

  const SortHeader = ({ k, children }: { k: SortKey; children: string }) => (
    <th className="py-2 pr-3 font-semibold" aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 uppercase hover:text-ink">
        {children}
        {sort.key === k && (sort.dir === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />)}
      </button>
    </th>
  );

  return (
    <>
      <PageHeader
        title="Historial de registros"
        description="Mediciones y observaciones recibidas en el servidor."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
            <Download /> Exportar CSV
          </Button>
        }
      />
      <SimulatedNotice hasSimulated={data.hasSimulated} hasReal={data.hasReal} source={filters.source} />

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tipo de registro">
          {([
            ['all', 'Todos'],
            ['measurements', 'Mediciones'],
            ['observations', 'Observaciones'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => {
                setTab(k);
                setPage(0);
              }}
              className={cn(
                'min-h-10 rounded-full px-4 text-sm font-semibold',
                tab === k ? 'bg-rain-500 text-white' : 'border border-line bg-white text-ink hover:bg-surface',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <FiltersBar
          value={filters}
          onChange={(v) => {
            setFilters(v);
            setPage(0);
          }}
          stations={data.stations}
          show={{ days: true, station: true, variable: tab !== 'observations', source: true }}
          dayOptions={[7, 30, 90, 365]}
        />
        <label className="relative block">
          <span className="sr-only">Buscar</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Buscar por sector, estado o descripción…"
            className="min-h-11 w-full rounded-lg border border-line pl-10 pr-3"
          />
        </label>
      </div>

      <Card>
        <CardContent className="pt-4">
          {visible.length === 0 ? (
            <EmptyState icon={Search} title="No hay registros con estos filtros" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="border-b border-line text-xs tracking-wide text-muted">
                  <tr>
                    <SortHeader k="date">Fecha y hora</SortHeader>
                    <th className="py-2 pr-3 font-semibold uppercase">Tipo</th>
                    <th className="py-2 pr-3 font-semibold uppercase">Descripción / datos</th>
                    <SortHeader k="station">Sector</SortHeader>
                    <SortHeader k="source">Origen</SortHeader>
                    <th className="py-2 font-semibold uppercase">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((r) => (
                    <tr key={r.id} className="align-top">
                      <td className="py-2.5 pr-3">
                        <span className="whitespace-nowrap font-medium">{formatChile(r.date)}</span>
                        <span className="block whitespace-nowrap text-xs text-muted">
                          Recibido {formatChile(r.kind === 'measurement' ? r.m.receivedAtServer : r.o.receivedAtServer, 'dd/MM HH:mm')}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {r.kind === 'observation' ? (
                          <MessageSquareText className="size-5 text-ok-500" aria-label="Observación" />
                        ) : r.m.variableType === 'precipitation' ? (
                          <CloudRain className="size-5 text-rain-500" aria-label="Precipitación" />
                        ) : (
                          <Thermometer className="size-5 text-temp-500" aria-label="Temperatura" />
                        )}
                      </td>
                      <td className="max-w-md py-2.5 pr-3">
                        {r.kind === 'measurement' ? (
                          <>
                            <span className="font-semibold">{formatMeasurementValue(r.m)}</span>
                            <span className="block text-xs text-muted">
                              {STATUS_LABELS[r.m.status]}
                              {r.m.periodStart && r.m.periodEnd && ` · ${formatInterval(r.m.periodStart, r.m.periodEnd)}`}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-semibold">{OBSERVATION_CATEGORY_LABELS[r.o.category]}</span>
                            <span className="block text-xs text-muted">{r.o.description}</span>
                          </>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">{r.station}</td>
                      <td className="py-2.5 pr-3">
                        {r.kind === 'measurement' ? (
                          <SourceBadge source={r.m.source} deviceCode={r.m.deviceCode} />
                        ) : (
                          <SourceBadge source={r.o.source} />
                        )}
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {r.kind === 'measurement' ? (
                            <>
                              <QualityBadges m={r.m} />
                              <DelayBadge m={r.m} />
                            </>
                          ) : (
                            <ModerationBadge status={r.o.moderationStatus} />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <p>
              {isFetching && 'Actualizando… · '}Mostrando {rows.length ? current * PAGE_SIZE + 1 : 0}–{Math.min(rows.length, (current + 1) * PAGE_SIZE)} de {rows.length} registros
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Página anterior">
                <ChevronLeft />
              </Button>
              <span className="min-w-20 text-center font-medium text-ink">
                Página {current + 1} de {pages}
              </span>
              <Button variant="outline" size="icon" onClick={() => setPage(current + 1)} disabled={current >= pages - 1} aria-label="Página siguiente">
                <ChevronRight />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
