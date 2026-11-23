import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder';

export function MyStationsPage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <PageHeader title="Mis estaciones" description="Estaciones asignadas a su cuenta por la administración." />
      <PhasePlaceholder
        phase="Fase 3 y 4"
        items={[
          'Listado de estaciones asignadas (descargadas para uso sin conexión)',
          'Registro de precipitación con intervalo, estado de lectura y fotografía',
          'Registro de temperatura y observaciones',
          'Estado de sincronización de los registros guardados en el teléfono',
        ]}
      />
    </RequireRole>
  );
}
