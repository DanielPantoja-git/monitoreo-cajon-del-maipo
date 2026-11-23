import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder';

export function AdminPage() {
  return (
    <RequireRole roles={['admin']}>
      <PageHeader title="Administración" description="Gestión de observadores, estaciones, moderación y bitácora." />
      <PhasePlaceholder
        phase="Fase 3 y Fase 8"
        items={[
          'Invitación, desactivación y reactivación de observadores',
          'Asignación de estaciones con historial',
          'Moderación de observaciones y aprobación de correcciones',
          'Bitácora de auditoría y exportaciones',
          'Limpieza de datos simulados sin afectar datos reales',
        ]}
      />
    </RequireRole>
  );
}
