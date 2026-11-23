import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
      // Sin conexión, mostrar lo último cargado en lugar de un error.
      networkMode: 'offlineFirst',
      refetchOnWindowFocus: false,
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
      { path: 'administracion', element: <AdminPage /> },
      { path: 'ingresar', element: <LoginPage /> },
      { path: 'recuperar-contrasena', element: <ForgotPasswordPage /> },
      { path: 'nueva-contrasena', element: <SetPasswordPage /> },
      { path: 'mi-cuenta', element: <AccountPage /> },
      { path: 'registrar/precipitacion', element: <RecordPrecipitationPage /> },
      { path: 'registrar/temperatura', element: <RecordTemperaturePage /> },
      { path: 'registrar/observacion', element: <ReportObservationPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  );
}
