import { useQuery } from '@tanstack/react-query';
import { UserPlus, Users } from 'lucide-react';
import { InviteForm } from '@/components/admin/InviteForm';
import { UsersTable } from '@/components/admin/UsersTable';
import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadError, Loading } from '@/components/ui/loading';
import { listUsers } from '@/services/admin/adminService';
import { useSession } from '@/services/auth/SessionContext';
import { listStations } from '@/services/stations/stationsService';

function AdminContent() {
  const { session } = useSession();
  const users = useQuery({ queryKey: ['admin-users'], queryFn: listUsers });
  const stations = useQuery({ queryKey: ['admin-stations'], queryFn: listStations });

  if (users.isLoading || stations.isLoading) return <Loading />;
  if (users.isError || stations.isError) return <LoadError />;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="size-5 text-rain-500" /> Invitar observador
          </CardTitle>
        </CardHeader>
        <CardContent>
          <InviteForm stations={stations.data ?? []} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="size-5 text-rain-500" /> Cuentas ({users.data?.length ?? 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <UsersTable users={users.data ?? []} stations={stations.data ?? []} currentUserId={session!.user.id} />
        </CardContent>
      </Card>

      <PhasePlaceholder
        phase="Fase 8"
        items={['Gestión de estaciones', 'Moderación y correcciones', 'Bitácora y exportaciones', 'Limpieza de datos simulados']}
      />
    </>
  );
}

export function AdminPage() {
  return (
    <RequireRole roles={['admin']}>
      <PageHeader title="Administración" description="Invitaciones, cuentas y asignación de estaciones. Cada acción queda en la bitácora." />
      <AdminContent />
    </RequireRole>
  );
}
