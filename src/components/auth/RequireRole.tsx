import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useSession } from '@/services/auth/SessionContext';
import type { UserRole } from '@/types/domain';

/**
 * Protección de rutas en el frontend. Es solo una ayuda de navegación:
 * la autorización real la aplica el servidor (RLS y funciones, Fase 3).
 */
export function RequireRole({ roles, children }: { roles: readonly UserRole[]; children: ReactNode }) {
  const { role } = useSession();
  if (roles.includes(role)) return <>{children}</>;
  return (
    <Card>
      <EmptyState icon={Lock} title="Esta sección requiere iniciar sesión con permisos">
        <p>Si usted es observador comunitario, ingrese con la cuenta que le envió la administración.</p>
        <Button asChild className="mt-4">
          <Link to="/ingresar">Ingresar</Link>
        </Button>
      </EmptyState>
    </Card>
  );
}
