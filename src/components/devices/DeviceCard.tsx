import { useQuery } from '@tanstack/react-query';
import { Ban, ChevronDown, KeyRound, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { LoadError, Loading } from '@/components/ui/loading';
import {
  contactStatus,
  listDeviceEvents,
  mmPerTip,
  type DeviceEvent,
  type ManagedDevice,
} from '@/services/devices/devicesService';
import { describeDelay, formatChile, hoursBetween } from '@/utils/datetime';

const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 });

const TIME_QUALITY: Record<string, string> = {
  ntp: 'hora de internet (NTP)', rtc: 'reloj interno', estimated: 'hora estimada', unknown: 'hora desconocida',
};

const EVENT_LABEL: Record<string, string> = {
  credential_issued: 'Clave generada',
  config_changed: 'Configuración cambiada',
  revoked: 'Revocado',
  auth_failed: 'Intento con clave inválida',
  ingest: 'Envío recibido',
};

function EventRow({ e }: { e: DeviceEvent }) {
  const m = (e.metadata ?? {}) as Record<string, unknown>;
  const env = Array.isArray(m.environment) ? (m.environment as { humidity_pct?: number; temperature_c?: number }[]) : [];
  const last = env[env.length - 1];
  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className={e.event_type === 'auth_failed' ? 'font-semibold text-warn-700' : 'font-semibold'}>
          {EVENT_LABEL[e.event_type] ?? e.event_type}
        </span>
        <time className="text-xs text-muted" dateTime={e.received_at}>{formatChile(e.received_at)}</time>
      </div>
      {e.description && <p className="text-muted">{e.description}</p>}
      {e.event_type === 'ingest' && (
        <p className="text-xs text-muted">
          {typeof m.firmware === 'string' && <>Firmware {m.firmware} · </>}
          {typeof m.rssi === 'number' && <>Señal WiFi {m.rssi} dBm · </>}
          {last && (last.temperature_c != null || last.humidity_pct != null) && (
            <>Último dato técnico: {last.temperature_c != null && `${nf.format(last.temperature_c)} °C`}{last.temperature_c != null && last.humidity_pct != null && ', '}{last.humidity_pct != null && `${nf.format(last.humidity_pct)} % HR`}</>
          )}
        </p>
      )}
    </li>
  );
}

function Events({ deviceId }: { deviceId: string }) {
  const { data, isLoading, isError } = useQuery({ queryKey: ['device-events', deviceId], queryFn: () => listDeviceEvents(deviceId), refetchInterval: 60_000 });
  if (isLoading) return <Loading label="Cargando eventos…" />;
  if (isError) return <LoadError />;
  if (!data?.length) return <p className="py-2 text-sm text-muted">Sin eventos todavía.</p>;
  return <ul className="divide-y divide-line">{data.map((e) => <EventRow key={e.id} e={e} />)}</ul>;
}

export function DeviceCard({
  device,
  stationLabel,
  onEdit,
  onRotate,
  onRevoke,
}: {
  device: ManagedDevice;
  stationLabel: string;
  onEdit: () => void;
  onRotate: () => void;
  onRevoke: () => void;
}) {
  const [open, setOpen] = useState(false);
  const p = device.sensor_configuration.precipitation;
  const t = device.sensor_configuration.temperature;
  const status = device.is_active ? contactStatus(device.last_seen_at) : null;
  const readOnly = device.is_simulated;

  return (
    <li className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{device.device_code} · {device.name}</p>
          <p className="text-sm text-muted">{stationLabel}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {device.is_simulated && <Badge tone="sim">Simulado</Badge>}
            {!device.is_active && <Badge tone="warn">Revocado{device.revoked_at ? ` el ${formatChile(device.revoked_at, 'dd/MM/yyyy')}` : ''}</Badge>}
            {status === 'never' && <Badge tone="neutral">Aún no se conecta</Badge>}
            {status === 'ok' && <Badge tone="ok">En línea</Badge>}
            {status === 'late' && <Badge tone="warn">Con retraso</Badge>}
            {status === 'lost' && <Badge tone="warn">Sin contacto</Badge>}
          </div>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={onEdit}><Pencil /> Calibración</Button>
            <Button size="sm" variant="outline" onClick={onRotate}><KeyRound /> {device.is_active ? 'Nueva clave' : 'Reactivar con clave nueva'}</Button>
            {device.is_active && <Button size="sm" variant="outline" onClick={onRevoke} className="text-red-700"><Ban /> Revocar</Button>}
          </div>
        )}
      </div>

      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div><dt className="inline text-muted">Último contacto: </dt><dd className="inline">
          {device.last_seen_at
            ? <>{formatChile(device.last_seen_at)} (hace {describeDelay(hoursBetween(device.last_seen_at, new Date().toISOString()))}){device.time_quality && ` · ${TIME_QUALITY[device.time_quality] ?? device.time_quality}`}</>
            : 'nunca'}
        </dd></div>
        <div><dt className="inline text-muted">Pluviómetro: </dt><dd className="inline">
          {device.is_simulated && !p ? 'datos simulados (sin calibración)' : p ? <>{nf.format(mmPerTip(p.ml_per_tip, p.funnel_area_cm2))} mm por vuelco ({nf.format(p.ml_per_tip)} ml · boca {nf.format(p.funnel_area_cm2)} cm² · {p.pulses_per_tip} pulso{p.pulses_per_tip === 2 ? 's' : ''}/vuelco)</> : 'no tiene'}
        </dd></div>
        <div><dt className="inline text-muted">Temperatura: </dt><dd className="inline">
          {t ? <>{t.sensor ?? 'sensor sin indicar'} · {t.shielded ? `bajo abrigo (se publica)` : 'sin abrigo (no se publica)'}</> : 'no tiene'}
        </dd></div>
        {device.installed_at && <div><dt className="inline text-muted">Instalado: </dt><dd className="inline">{formatChile(`${device.installed_at}T12:00:00Z`, 'dd/MM/yyyy')}</dd></div>}
      </dl>

      <div>
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <ChevronDown className={open ? 'rotate-180' : ''} /> {open ? 'Ocultar eventos' : 'Ver eventos'}
        </Button>
        {open && <div className="mt-1 rounded-lg border border-line px-3"><Events deviceId={device.id} /></div>}
      </div>
    </li>
  );
}
