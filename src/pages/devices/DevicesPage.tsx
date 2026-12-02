import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Cpu, Plus, Usb } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { RequireRole } from '@/components/auth/RequireRole';
import { CredentialPanel } from '@/components/devices/CredentialPanel';
import { DeviceCard } from '@/components/devices/DeviceCard';
import { DeviceForm } from '@/components/devices/DeviceForm';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError, Loading } from '@/components/ui/loading';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { useDeviceAccess } from '@/hooks/useDeviceAccess';
import { deviceToForm, emptyDeviceForm } from '@/services/devices/deviceForm';
import {
  createDevice,
  deviceErrorMessage,
  listManagedDevices,
  revokeDevice,
  rotateDeviceCredential,
  updateDevice,
  type ManagedDevice,
} from '@/services/devices/devicesService';

type Mode =
  | { kind: 'list' }
  | { kind: 'new' }
  | { kind: 'edit'; device: ManagedDevice }
  | { kind: 'credential'; code: string; secret: string; rotated: boolean };

function DevicesManager() {
  const qc = useQueryClient();
  const access = useDeviceAccess();
  const stationIds = access.stations.map((s) => s.id);
  const devices = useQuery({
    queryKey: ['managed-devices', stationIds],
    queryFn: () => listManagedDevices(stationIds),
    enabled: access.isSuccess,
    refetchInterval: 60_000,
  });
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const [confirmRotate, setConfirmRotate] = useState<ManagedDevice | null>(null);
  const [revoking, setRevoking] = useState<ManagedDevice | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['managed-devices'] });

  if (access.isLoading || (access.isSuccess && devices.isLoading)) return <Loading />;
  if (access.isError || devices.isError) return <LoadError />;
  if (!access.canManage) {
    return (
      <Card>
        <EmptyState icon={Cpu} title="No tiene dispositivos a su cargo">
          Para registrar un nodo ESP32, la administración debe marcarle como responsable de una estación
          (Administración → Cuentas → “Gestiona dispositivos”).
        </EmptyState>
      </Card>
    );
  }

  const label = (stationId: string) => {
    const s = access.stations.find((x) => x.id === stationId);
    return s ? `${s.station_code} · ${s.name}` : 'Estación';
  };

  if (mode.kind === 'credential') {
    return <CredentialPanel deviceCode={mode.code} secret={mode.secret} rotated={mode.rotated} onDone={() => setMode({ kind: 'list' })} />;
  }

  if (mode.kind === 'new' || mode.kind === 'edit') {
    const isNew = mode.kind === 'new';
    return (
      <Card>
        <CardHeader><CardTitle>{isNew ? 'Nuevo dispositivo' : `Calibración de ${mode.device.device_code}`}</CardTitle></CardHeader>
        <CardContent>
          <DeviceForm
            isNew={isNew}
            stations={access.stations}
            initial={isNew ? emptyDeviceForm(access.stations.length === 1 ? access.stations[0].id : '') : deviceToForm(mode.device)}
            onCancel={() => setMode({ kind: 'list' })}
            onSave={async (input) => {
              if (isNew) {
                const c = await createDevice(input);
                refresh();
                setMode({ kind: 'credential', code: c.device_code, secret: c.secret, rotated: false });
              } else {
                await updateDevice(mode.device.id, input);
                refresh();
                setMode({ kind: 'list' });
              }
            }}
          />
        </CardContent>
      </Card>
    );
  }

  const list = devices.data ?? [];
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Dispositivos ({list.length})</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><Link to="/dispositivos/instalar"><Usb /> Instalar programa</Link></Button>
            <Button size="sm" onClick={() => { setActionError(null); setMode({ kind: 'new' }); }}><Plus /> Nuevo dispositivo</Button>
          </div>
        </CardHeader>
        <CardContent>
          {actionError && <Alert tone="error" className="mb-3">{actionError}</Alert>}
          {confirmRotate && (
            <Alert tone="warn" className="mb-3">
              <p><strong>¿Generar una clave nueva para {confirmRotate.device_code}?</strong> La clave actual dejará de funcionar
                de inmediato: el equipo no podrá enviar datos hasta configurarlo con la nueva (sus lecturas quedan guardadas en él).</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={async () => {
                  const d = confirmRotate;
                  setConfirmRotate(null);
                  try {
                    const secret = await rotateDeviceCredential(d.id);
                    refresh();
                    setMode({ kind: 'credential', code: d.device_code, secret, rotated: true });
                  } catch (e) { setActionError(deviceErrorMessage(e)); }
                }}>Sí, generar clave nueva</Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmRotate(null)}>Cancelar</Button>
              </div>
            </Alert>
          )}
          {list.length === 0 ? (
            <EmptyState icon={Cpu} title="Aún no hay dispositivos">
              Registre su nodo ESP32 con “Nuevo dispositivo”. Recibirá un código y una clave para configurarlo.
            </EmptyState>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {list.map((d) => (
                <DeviceCard
                  key={d.id}
                  device={d}
                  stationLabel={label(d.station_id)}
                  onEdit={() => { setActionError(null); setMode({ kind: 'edit', device: d }); }}
                  onRotate={() => { setActionError(null); setConfirmRotate(d); }}
                  onRevoke={() => { setActionError(null); setRevoking(d); }}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <ReasonDialog
        open={revoking !== null}
        title={`Revocar ${revoking?.device_code ?? ''}`}
        description="El dispositivo dejará de poder enviar datos de inmediato. Sus mediciones anteriores se conservan. Puede reactivarlo más tarde generando una clave nueva."
        confirmLabel="Revocar"
        destructive
        onClose={() => setRevoking(null)}
        onConfirm={async (reason) => {
          try {
            await revokeDevice(revoking!.id, reason);
          } catch (e) {
            throw new Error(deviceErrorMessage(e));
          }
          refresh();
        }}
      />
    </>
  );
}

export function DevicesPage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <PageHeader title="Dispositivos" description="Nodos ESP32: registro, calibración, claves y último contacto." />
      <DevicesManager />
    </RequireRole>
  );
}
