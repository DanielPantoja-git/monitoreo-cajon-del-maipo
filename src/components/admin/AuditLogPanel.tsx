import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, ScrollText } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { TextField } from '@/components/ui/field';
import { LoadError, Loading } from '@/components/ui/loading';
import { Select } from '@/components/ui/select';
import { AUDIT_PAGE, listAuditLogs, listProfileNames } from '@/services/admin/auditService';
import { formatChile } from '@/utils/datetime';

const ACTION_LABEL: Record<string, string> = {
  'user.created': 'Cuenta creada', 'user.invited': 'Invitación enviada', 'user.activated': 'Cuenta activada',
  'user.disabled': 'Cuenta desactivada', 'user.reactivated': 'Cuenta reactivada', 'user.role_changed': 'Cambio de rol',
  'user.sessions_revoked': 'Sesiones cerradas', 'station.created': 'Estación creada', 'station.updated': 'Estación modificada',
  'station_assignment.created': 'Estación asignada', 'station_assignment.revoked': 'Asignación retirada',
  'measurement.created': 'Medición recibida', 'measurement.corrected': 'Medición corregida',
  'measurement.validation_changed': 'Validación de medición', 'observation.moderated': 'Observación moderada',
  'observation.updated': 'Observación modificada', 'system_setting.updated': 'Parámetro modificado',
  'device.created': 'Dispositivo creado', 'device.updated': 'Dispositivo modificado', 'simulated_data.purged': 'Datos simulados eliminados',
};

/** Bitácora de eventos administrativos (PROMPT §16). Solo lectura: nadie puede editarla. */
export function AuditLogPanel() {
  const [page, setPage] = useState(0);
  const [entity, setEntity] = useState('all');
  const [action, setAction] = useState('');
  const logs = useQuery({ queryKey: ['audit', page, entity, action], queryFn: () => listAuditLogs({ page, entity, actionLike: action }) });
  const names = useQuery({ queryKey: ['profile-names'], queryFn: listProfileNames });
  const pages = Math.max(1, Math.ceil((logs.data?.total ?? 0) / AUDIT_PAGE));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 rounded-xl border border-line bg-white p-4 sm:grid-cols-2">
        <Select label="Tipo" value={entity} onChange={(e) => { setEntity(e.target.value); setPage(0); }}>
          <option value="all">Todos</option>
          <option value="profile">Cuentas</option>
          <option value="station">Estaciones</option>
          <option value="station_assignment">Asignaciones</option>
          <option value="measurement">Mediciones</option>
          <option value="observation">Observaciones</option>
          <option value="system_setting">Parámetros</option>
          <option value="system">Sistema</option>
        </Select>
        <TextField label="Buscar acción" placeholder="Ej.: disabled, corrected" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} />
      </div>
      {logs.isLoading ? <Loading /> : logs.isError ? <LoadError /> : !logs.data?.rows.length ? (
        <Card><EmptyState icon={ScrollText} title="Sin eventos" /></Card>
      ) : (
        <Card>
          <CardContent className="pt-4">
            <ul className="flex flex-col divide-y divide-line">
              {logs.data.rows.map((r) => {
                const meta = r.metadata as Record<string, unknown>;
                const reason = typeof meta.reason === 'string' ? meta.reason : null;
                const cambios = meta.cambios as Record<string, { antes: unknown; despues: unknown }> | undefined;
                return (
                  <li key={r.id} className="py-2.5 text-sm">
                    <p className="flex flex-wrap justify-between gap-2">
                      <span className="font-semibold">{ACTION_LABEL[r.action] ?? r.action}</span>
                      <span className="text-xs text-muted">{formatChile(r.created_at, 'dd/MM/yyyy HH:mm:ss')}</span>
                    </p>
                    <p className="text-xs text-muted">
                      Por: {r.actor_id ? names.data?.get(r.actor_id) ?? r.actor_id.slice(0, 8) : 'sistema'} · {r.entity_type}{r.entity_id ? ` ${/^[0-9a-f-]{36}$/i.test(r.entity_id) ? r.entity_id.slice(0, 8) : r.entity_id}` : ''}
                      {reason && ` · Motivo: ${reason}`}
                    </p>
                    {cambios && Object.keys(cambios).length > 0 && (
                      <ul className="mt-1 text-xs text-muted">
                        {Object.entries(cambios).map(([k, v]) => (<li key={k}><code>{k}</code>: {JSON.stringify(v.antes)} → {JSON.stringify(v.despues)}</li>))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex items-center justify-end gap-2 text-sm">
              <Button variant="outline" size="icon" disabled={page === 0} onClick={() => setPage(page - 1)} aria-label="Página anterior"><ChevronLeft /></Button>
              <span>Página {page + 1} de {pages} · {logs.data.total} eventos</span>
              <Button variant="outline" size="icon" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Página siguiente"><ChevronRight /></Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
