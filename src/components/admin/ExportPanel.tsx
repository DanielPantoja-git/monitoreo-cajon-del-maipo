import { Download } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchAllRows } from '@/services/admin/auditService';
import { downloadCsv, toCsv } from '@/utils/csv';
import { formatChile } from '@/utils/datetime';

type Row = Record<string, unknown>;
const cell = (v: unknown) => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'number' ? String(v).replace('.', ',') : String(v));

const EXPORTS = [
  { key: 'measurements', label: 'Mediciones (todas, con estado y origen)', table: 'measurements' as const, order: 'measured_at',
    cols: 'id, variable_type, value, unit, measurement_status, measured_at, period_start, period_end, entered_at_client, received_at_server, time_quality, station_id, source, observer_id, device_id, external_id, precipitation_form, estimated_min_value, snow_melt_method, sensor_conditions, validation_status, notes' },
  { key: 'observations', label: 'Observaciones (todos los estados de moderación)', table: 'observations' as const, order: 'observed_at',
    cols: 'id, category, description, observed_at, entered_at_client, received_at_server, station_id, sector, location_note, observer_id, source, moderation_status, moderation_note, published_at' },
  { key: 'audit', label: 'Bitácora administrativa', table: 'audit_logs' as const, order: 'created_at',
    cols: 'id, actor_id, action, entity_type, entity_id, metadata, created_at' },
];

/** Exportaciones (PROMPT §4.3). Fechas en UTC (ISO) para no perder precisión; la identidad va seudonimizada (id). */
export function ExportPanel() {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const run = async (e: (typeof EXPORTS)[number]) => {
    setBusy(e.key);
    setMsg(null);
    try {
      const rows = await fetchAllRows<Row>(e.table, e.cols, e.order);
      const headers = e.cols.split(',').map((c) => c.trim());
      downloadCsv(`${e.key}_${formatChile(new Date(), 'yyyy-MM-dd_HHmm')}.csv`, toCsv(headers, rows.map((r) => headers.map((h) => cell(r[h])))));
      setMsg(`Exportados ${rows.length} registros.`);
    } catch (err) {
      setMsg(`No fue posible exportar: ${(err as { message?: string }).message ?? ''}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Exportar datos</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          Archivos CSV (separador ";", compatibles con Excel). Las fechas van en UTC (formato ISO). Las personas se identifican por su id, no por nombre ni correo. Guarde estos archivos en un lugar seguro: contienen datos personales seudonimizados.
        </p>
        {msg && <Alert tone="info">{msg}</Alert>}
        {EXPORTS.map((e) => (
          <Button key={e.key} variant="outline" className="justify-start" disabled={busy !== null} onClick={() => run(e)}>
            <Download /> {busy === e.key ? 'Exportando…' : e.label}
          </Button>
        ))}
        <p className="text-xs text-muted">El respaldo completo de la base de datos y de las fotos se documentará en la Fase 9 (BACKUP_AND_RESTORE.md).</p>
      </CardContent>
    </Card>
  );
}
