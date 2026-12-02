import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Cpu, LogOut, Plus, UserCheck, UserX, X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ReasonDialog } from '@/components/ui/reason-dialog';
import { ROLE_LABELS } from '@/constants/labels';
import {
  adminErrorMessage,
  assignStation,
  endAssignment,
  revokeSessions,
  setAccountStatus,
  type AdminUser,
} from '@/services/admin/adminService';
import { setAssignmentDeviceManager } from '@/services/devices/devicesService';
import { formatChile } from '@/utils/datetime';

const STATUS = {
  invited: { label: 'Invitada', tone: 'warn' },
  active: { label: 'Activa', tone: 'ok' },
  disabled: { label: 'Desactivada', tone: 'neutral' },
} as const;

type Pending =
  | { kind: 'disable' | 'enable' | 'sessions'; user: AdminUser }
  | { kind: 'unassign'; user: AdminUser; assignmentId: string; code: string };

interface StationOption {
  id: string;
  station_code: string;
  sector: string;
  is_active: boolean;
}

export function UsersTable({ users, stations, currentUserId }: { users: AdminUser[]; stations: StationOption[]; currentUserId: string }) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [assignPick, setAssignPick] = useState<Record<string, string>>({});
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-users'] });

  const assign = useMutation({
    mutationFn: ({ userId, stationId }: { userId: string; stationId: string }) => assignStation(userId, stationId),
    onSuccess: () => {
      setError(null);
      void refresh();
    },
    onError: (e) => setError(adminErrorMessage(e)),
  });

  // Responsable de estación: puede registrar y gestionar los dispositivos de ESA estación.
  const toggleManager = useMutation({
    mutationFn: ({ assignmentId, value }: { assignmentId: string; value: boolean }) => setAssignmentDeviceManager(assignmentId, value),
    onSuccess: () => {
      setError(null);
      void refresh();
      void qc.invalidateQueries({ queryKey: ['manageable-stations'] });
    },
    onError: (e) => setError(adminErrorMessage(e)),
  });

  const confirm = async (reason: string) => {
    if (!pending) return;
    try {
      if (pending.kind === 'disable') await setAccountStatus(pending.user.id, 'disabled', reason);
      if (pending.kind === 'enable') await setAccountStatus(pending.user.id, 'active', reason);
      if (pending.kind === 'sessions') await revokeSessions(pending.user.id, reason);
      if (pending.kind === 'unassign') await endAssignment(pending.assignmentId, reason);
      await refresh();
    } catch (e) {
      throw new Error(adminErrorMessage(e));
    }
  };

  const dialogText: Record<Pending['kind'], { title: string; description: string; label: string; destructive?: boolean }> = {
    disable: {
      title: 'Desactivar cuenta',
      description: 'La persona no podrá registrar ni sincronizar datos y se cerrarán sus sesiones. Sus registros históricos se conservan. Es reversible.',
      label: 'Desactivar',
      destructive: true,
    },
    enable: { title: 'Reactivar cuenta', description: 'La persona podrá volver a ingresar y registrar en sus estaciones.', label: 'Reactivar' },
    sessions: {
      title: 'Cerrar sesiones',
      description: 'Se cerrarán todas las sesiones abiertas (por ejemplo, si perdió su teléfono). Deberá ingresar de nuevo.',
      label: 'Cerrar sesiones',
    },
    unassign: {
      title: 'Retirar estación',
      description: 'La persona dejará de poder registrar en esta estación. La asignación queda en el historial.',
      label: 'Retirar',
      destructive: true,
    },
  };

  return (
    <>
      {error && <Alert tone="error" className="mb-3">{error}</Alert>}
      <ul className="flex flex-col divide-y divide-line">
        {users.map((u) => {
          const assigned = new Set(u.stations.map((s) => s.station_id));
          const available = stations.filter((s) => s.is_active && !assigned.has(s.id));
          const isSelf = u.id === currentUserId;
          return (
            <li key={u.id} className="flex flex-col gap-3 py-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {u.full_name || 'Sin nombre'} {isSelf && <span className="text-xs text-muted">(usted)</span>}
                  </p>
                  <p className="break-all text-sm text-muted">{u.email}</p>
                  <p className="text-xs text-muted">
                    Último ingreso: {u.last_sign_in_at ? formatChile(u.last_sign_in_at) : 'nunca'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="navy">{ROLE_LABELS[u.role]}</Badge>
                  <Badge tone={STATUS[u.account_status].tone}>{STATUS[u.account_status].label}</Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {u.stations.length === 0 && <span className="text-sm text-muted">Sin estaciones asignadas</span>}
                {u.stations.map((s) => (
                  <span key={s.assignment_id} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface py-0.5 pl-2.5 pr-1 text-sm">
                    {s.station_code} · {s.sector}
                    {u.role === 'observer' && (
                      <button
                        type="button"
                        className={`ml-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.can_manage_devices ? 'bg-rain-500 text-white' : 'border border-line bg-white text-muted hover:text-ink'}`}
                        aria-pressed={Boolean(s.can_manage_devices)}
                        title="Responsable de estación: registra y gestiona los dispositivos ESP32 de esta estación"
                        disabled={toggleManager.isPending}
                        onClick={() => toggleManager.mutate({ assignmentId: s.assignment_id, value: !s.can_manage_devices })}
                      >
                        <Cpu className="size-3.5" /> {s.can_manage_devices ? 'Gestiona dispositivos' : 'Sin dispositivos'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="rounded-full p-1 hover:bg-white"
                      aria-label={`Retirar estación ${s.station_code}`}
                      onClick={() => setPending({ kind: 'unassign', user: u, assignmentId: s.assignment_id, code: s.station_code })}
                    >
                      <X className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {available.length > 0 && u.account_status !== 'disabled' && (
                  <div className="flex items-center gap-2">
                    <label className="sr-only" htmlFor={`asg-${u.id}`}>Estación para asignar</label>
                    <select
                      id={`asg-${u.id}`}
                      className="min-h-9 rounded-lg border border-line bg-white px-2 text-sm"
                      value={assignPick[u.id] ?? ''}
                      onChange={(e) => setAssignPick((p) => ({ ...p, [u.id]: e.target.value }))}
                    >
                      <option value="">Asignar estación…</option>
                      {available.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.station_code} · {s.sector}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!assignPick[u.id] || assign.isPending}
                      onClick={() => assign.mutate({ userId: u.id, stationId: assignPick[u.id] })}
                    >
                      <Plus /> Asignar
                    </Button>
                  </div>
                )}
                {!isSelf && u.account_status !== 'disabled' && (
                  <Button size="sm" variant="outline" onClick={() => setPending({ kind: 'disable', user: u })}>
                    <UserX /> Desactivar
                  </Button>
                )}
                {!isSelf && u.account_status === 'disabled' && (
                  <Button size="sm" variant="outline" onClick={() => setPending({ kind: 'enable', user: u })}>
                    <UserCheck /> Reactivar
                  </Button>
                )}
                {!isSelf && (
                  <Button size="sm" variant="ghost" onClick={() => setPending({ kind: 'sessions', user: u })}>
                    <LogOut /> Cerrar sesiones
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ReasonDialog
        open={pending !== null}
        title={pending ? `${dialogText[pending.kind].title}${pending.kind === 'unassign' ? ` ${pending.code}` : ''}` : ''}
        description={pending ? `${pending.user.email} — ${dialogText[pending.kind].description}` : ''}
        confirmLabel={pending ? dialogText[pending.kind].label : ''}
        destructive={pending ? dialogText[pending.kind].destructive : false}
        onConfirm={confirm}
        onClose={() => setPending(null)}
      />
    </>
  );
}
