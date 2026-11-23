import { Lock, UserX } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Loading } from '@/components/ui/loading';
import { useSession } from '@/services/auth/SessionContext';
import type { UserRole } from '@/types/domain';

/**
 * Protección de rutas en el frontend. Es una AYUDA de navegación: la
 * autorización real la aplica la base de datos (RLS + RPC) en cada operación.
 */
export function RequireRole({ roles, children }: { roles: readonly UserRole[]; children: ReactNode }) {
  const { loading, isAuthenticated, isDisabled, role, profile } = useSession();
  const location = useLocation();

  if (loading || (isAuthenticated && !profile)) return <Loading />;
  if (!isAuthenticated) {
    return <Navigate to={`/ingresar?siguiente=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (isDisabled) {
    return (
      <Card>
        <EmptyState icon={UserX} title="Su cuenta está desactivada">
          Sus registros anteriores se conservan. Si cree que es un error, contacte a la administración.
        </EmptyState>
      </Card>
    );
  }
  if (!roles.includes(role)) {
    return (
      <Card>
        <EmptyState icon={Lock} title="No tiene permisos para ver esta sección" />
      </Card>
    );
  }
  return <>{children}</>;
}
