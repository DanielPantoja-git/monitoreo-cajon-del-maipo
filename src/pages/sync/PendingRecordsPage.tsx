import { CheckCircle2, CircleAlert, CloudUpload, Loader2, RefreshCw, Smartphone, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Loading } from '@/components/ui/loading';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { useSyncQueue } from '@/hooks/useSyncQueue';
import type { QueueStatus } from '@/pwa/offline-storage/queue';
import { runSync } from '@/pwa/synchronization/runner';
import { formatChile } from '@/utils/datetime';

const STATUS: Record<QueueStatus, { label: string; tone: 'neutral' | 'rain' | 'ok' | 'warn'; icon: LucideIcon; help: string }> = {
  pending: { label: 'Pendiente de sincronización', tone: 'rain', icon: CloudUpload, help: 'Guardado en el teléfono. Se enviará automáticamente cuando haya señal.' },
  syncing: { label: 'Sincronizando', tone: 'rain', icon: Loader2, help: 'Enviando al servidor…' },
  synced: { label: 'Sincronizado', tone: 'ok', icon: CheckCircle2, help: 'Recibido por el servidor.' },
  error: { label: 'Error de sincronización', tone: 'warn', icon: CircleAlert, help: 'Falló el envío. Se reintentará automáticamente.' },
  needs_review: { label: 'Requiere revisión', tone: 'warn', icon: TriangleAlert, help: 'El servidor no lo aceptó. Se conserva en el teléfono; avise a la administración.' },
};

/**
 * Estado LOCAL de la cola (PROMPT §8.5, §8.6). Esta información existe solo
 * en el teléfono: no aparece en el panel público.
 */
export function PendingRecordsPage() {
  const { items, hasSession, ownerId, otherOwners, loaded } = useSyncQueue();
  const online = useOnlineStatus();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const sendNow = async () => {
    if (!ownerId) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await runSync(ownerId, { force: true });
      if (r?.stoppedBy === 'network') setMsg('No hay conexión con el servidor. Se reintentará automáticamente.');
      else if (r?.stoppedBy === 'auth') setMsg('Su sesión expiró. Ingrese nuevamente para enviar.');
      else if (r) setMsg(`Enviados: ${r.synced}. Pendientes: ${r.pending}.`);
    } finally {
      setBusy(false);
    }
  };

  const sorted = [...items].sort((a, b) => b.createdAtLocal.localeCompare(a.createdAtLocal));
  const unsent = items.filter((i) => i.status === 'pending' || i.status === 'error').length;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <PageHeader
        title="Registros en este teléfono"
        description="Lo que guardó en este dispositivo y su estado de envío. Esta lista no es pública."
        actions={
          <Button onClick={sendNow} disabled={!online || !hasSession || busy || unsent === 0}>
            <RefreshCw className={busy ? 'animate-spin' : undefined} /> Enviar ahora
          </Button>
        }
      />
      {!online && <Alert tone="warn">Sin conexión. Los registros quedan guardados y se enviarán solos cuando vuelva la señal.</Alert>}
      {msg && <Alert tone="info">{msg}</Alert>}
      {otherOwners > 0 && (
        <Alert tone="info">
          Este teléfono también tiene registros sin enviar de otra cuenta. Solo se enviarán cuando esa persona ingrese con su propia cuenta.
        </Alert>
      )}

      {!loaded ? (
        <Loading label="Leyendo los registros guardados en este teléfono…" />
      ) : sorted.length === 0 ? (
        <Card>
          <EmptyState icon={Smartphone} title="No hay registros guardados en este teléfono" />
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-4">
            <ul className="flex flex-col divide-y divide-line">
              {sorted.map((it) => {
                const st = STATUS[it.status];
                const Icon = st.icon;
                return (
                  <li key={it.id} className="flex flex-col gap-1.5 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-semibold">{it.summary}</p>
                      <Badge tone={st.tone}>
                        <Icon className={it.status === 'syncing' ? 'animate-spin' : undefined} /> {st.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted">
                      Guardado en el teléfono: {formatChile(it.createdAtLocal)} (hora del teléfono, informativa)
                      {it.syncedAt && ` · Recibido por el servidor: ${formatChile(it.syncedAt)}`}
                      {it.attempts > 0 && it.status !== 'synced' && ` · Intentos: ${it.attempts}`}
                    </p>
                    <p className="text-sm text-muted">{st.help}</p>
                    {it.lastError && it.status !== 'synced' && (
                      <p className="text-sm text-warn-700">Motivo: {it.lastError}</p>
                    )}
                    {it.serverNote && <p className="text-sm text-warn-700">Marcado para revisión: {it.serverNote}</p>}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted">
        Los registros enviados se conservan aquí 7 días como comprobante. Los pendientes, con error o en revisión nunca se borran automáticamente.
      </p>
    </div>
  );
}
