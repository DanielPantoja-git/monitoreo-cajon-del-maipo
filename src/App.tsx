import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { idbPersister, PERSISTED_QUERY_ROOTS } from '@/pwa/offline-storage/queryPersister';
import { PendingRecordsPage } from '@/pages/sync/PendingRecordsPage';
import { AppLayout } from '@/components/layout/AppLayout';
import { SessionProvider } from '@/services/auth/SessionContext';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { PrecipitationPage } from '@/pages/precipitation/PrecipitationPage';
import { TemperaturePage } from '@/pages/temperature/TemperaturePage';
import { ObservationsPage } from '@/pages/observations/ObservationsPage';
import { HistoryPage } from '@/pages/history/HistoryPage';
import { MapPage } from '@/pages/map/MapPage';
import { MyStationsPage } from '@/pages/stations/MyStationsPage';
import { DevicesPage } from '@/pages/devices/DevicesPage';
import { InstallFirmwarePage } from '@/pages/devices/InstallFirmwarePage';
import { AdminPage } from '@/pages/admin/AdminPage';
import { LoginPage } from '@/pages/login/LoginPage';
import { ForgotPasswordPage } from '@/pages/login/ForgotPasswordPage';
import { SetPasswordPage } from '@/pages/login/SetPasswordPage';
import { AccountPage } from '@/pages/account/AccountPage';
import { RecordPrecipitationPage } from '@/pages/record/RecordPrecipitationPage';
import { RecordTemperaturePage } from '@/pages/record/RecordTemperaturePage';
import { ReportObservationPage } from '@/pages/record/ReportObservationPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      // Debe ser >= maxAge de la persistencia para conservar datos offline.
      gcTime: 7 * 86_400_000,
      // Sin conexión, mostrar lo último cargado en lugar de un error.
      networkMode: 'offlineFirst',
      refetchOnWindowFocus: false,
    },
    mutations: {
      // Guardar es LOCAL (IndexedDB): debe funcionar sin señal. Con el valor por
      // defecto ('online') React Query pausaría el guardado al no haber conexión.
      networkMode: 'always',
    },
  },
});

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'precipitaciones', element: <PrecipitationPage /> },
      { path: 'temperatura', element: <TemperaturePage /> },
      { path: 'observaciones', element: <ObservationsPage /> },
      { path: 'historial', element: <HistoryPage /> },
      { path: 'mapa', element: <MapPage /> },
      { path: 'mis-estaciones', element: <MyStationsPage /> },
      { path: 'dispositivos', element: <DevicesPage /> },
      { path: 'dispositivos/instalar', element: <InstallFirmwarePage /> },
      { path: 'administracion', element: <AdminPage /> },
      { path: 'administracion/:seccion', element: <AdminPage /> },
      { path: 'ingresar', element: <LoginPage /> },
      { path: 'recuperar-contrasena', element: <ForgotPasswordPage /> },
      { path: 'nueva-contrasena', element: <SetPasswordPage /> },
      { path: 'mi-cuenta', element: <AccountPage /> },
      { path: 'registrar/precipitacion', element: <RecordPrecipitationPage /> },
      { path: 'registrar/temperatura', element: <RecordTemperaturePage /> },
      { path: 'registrar/observacion', element: <ReportObservationPage /> },
      { path: 'pendientes', element: <PendingRecordsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: idbPersister,
        maxAge: 7 * 86_400_000,
        buster: 'v1',
        dehydrateOptions: {
          shouldDehydrateQuery: (q) => q.state.status === 'success' && PERSISTED_QUERY_ROOTS.has(String(q.queryKey[0])),
        },
      }}
    >
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </PersistQueryClientProvider>
  );
}
