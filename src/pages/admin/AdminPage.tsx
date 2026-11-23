import { useQuery } from '@tanstack/react-query';
import { ClipboardCheck, Download, FlaskConical, MessageSquareWarning, RadioTower, ScrollText, SlidersHorizontal, UserPlus, Users } from 'lucide-react';
import { NavLink, Navigate, useParams } from 'react-router-dom';
import { AuditLogPanel } from '@/components/admin/AuditLogPanel';
import { ExportPanel } from '@/components/admin/ExportPanel';
import { InviteForm } from '@/components/admin/InviteForm';
import { MeasurementReview } from '@/components/admin/MeasurementReview';
import { ModerationPanel } from '@/components/admin/ModerationPanel';
import { SettingsPanel } from '@/components/admin/SettingsPanel';
import { SimulatedDataPanel } from '@/components/admin/SimulatedDataPanel';
import { StationsAdmin } from '@/components/admin/StationsAdmin';
import { UsersTable } from '@/components/admin/UsersTable';
import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadError, Loading } from '@/components/ui/loading';
import { listUsers } from '@/services/admin/adminService';
import { useSession } from '@/services/auth/SessionContext';
import { listStations } from '@/services/stations/stationsService';
import { cn } from '@/utils/cn';

const SECTIONS = [
  { key: 'cuentas', label: 'Cuentas', icon: Users },
  { key: 'estaciones', label: 'Estaciones', icon: RadioTower },
  { key: 'moderacion', label: 'Moderación', icon: MessageSquareWarning },
  { key: 'mediciones', label: 'Revisión de mediciones', icon: ClipboardCheck },
  { key: 'bitacora', label: 'Bitácora', icon: ScrollText },
  { key: 'parametros', label: 'Parámetros', icon: SlidersHorizontal },
  { key: 'exportar', label: 'Exportar', icon: Download },
  { key: 'simulados', label: 'Datos simulados', icon: FlaskConical },
] as const;

function Accounts() {
  const { session } = useSession();
  const users = useQuery({ queryKey: ['admin-users'], queryFn: listUsers });
  const stations = useQuery({ queryKey: ['admin-stations'], queryFn: listStations });
  if (users.isLoading || stations.isLoading) return <Loading />;
  if (users.isError || stations.isError) return <LoadError />;
  return (
    <>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><UserPlus className="size-5 text-rain-500" /> Invitar observador</CardTitle></CardHeader>
        <CardContent><InviteForm stations={stations.data ?? []} /></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Users className="size-5 text-rain-500" /> Cuentas ({users.data?.length ?? 0})</CardTitle></CardHeader>
        <CardContent><UsersTable users={users.data ?? []} stations={stations.data ?? []} currentUserId={session!.user.id} /></CardContent>
      </Card>
    </>
  );
}

function Section({ name }: { name: string }) {
  switch (name) {
    case 'cuentas': return <Accounts />;
    case 'estaciones': return <StationsAdmin />;
    case 'moderacion': return <ModerationPanel />;
    case 'mediciones': return <MeasurementReview />;
    case 'bitacora': return <AuditLogPanel />;
    case 'parametros': return <SettingsPanel />;
    case 'exportar': return <ExportPanel />;
    case 'simulados': return <SimulatedDataPanel />;
    default: return <Navigate to="/administracion/cuentas" replace />;
  }
}

export function AdminPage() {
  const { seccion = 'cuentas' } = useParams();
  return (
    <RequireRole roles={['admin']}>
      <PageHeader title="Administración" description="Cada acción queda registrada en la bitácora con su autor y motivo." />
      <nav aria-label="Secciones de administración" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {SECTIONS.map(({ key, label, icon: Icon }) => (
          <NavLink
            key={key}
            to={`/administracion/${key}`}
            className={({ isActive }) =>
              cn(
                'flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold',
                isActive || (key === 'cuentas' && seccion === 'cuentas') ? 'bg-navy-900 text-white' : 'border border-line bg-white hover:bg-surface',
              )
            }
          >
            <Icon className="size-4" /> {label}
          </NavLink>
        ))}
      </nav>
      <Section name={seccion} />
    </RequireRole>
  );
}

