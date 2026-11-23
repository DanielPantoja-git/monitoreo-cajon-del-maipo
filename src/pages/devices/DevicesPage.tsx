import { RequireRole } from '@/components/auth/RequireRole';
import { PageHeader } from '@/components/layout/PageHeader';
import { PhasePlaceholder } from '@/components/layout/PhasePlaceholder';

export function DevicesPage() {
  return (
    <RequireRole roles={['admin']}>
      <PageHeader title="Dispositivos" description="Nodos ESP32 experimentales y su última comunicación." />
      <PhasePlaceholder
        phase="Fase 7 (pospuesta: aún no hay nodo ESP32)"
        items={[
          'Registro de dispositivos con credencial propia (revocable y rotable)',
          'Última comunicación y calidad de la hora (NTP, RTC, estimada, desconocida)',
          'Eventos del dispositivo y simulador de envíos',
        ]}
      />
    </RequireRole>
  );
}
