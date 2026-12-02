import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RequireRole } from '@/components/auth/RequireRole';
import { WebInstallButton } from '@/components/devices/WebInstallButton';
import { PageHeader } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FIRMWARE } from '@/constants/firmware';

const mb = (FIRMWARE.sizeBytes / 1024 / 1024).toLocaleString('es-CL', { maximumFractionDigits: 1 });

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-rain-500 text-base text-white">{n}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-[0.95rem] leading-relaxed">{children}</CardContent>
    </Card>
  );
}

export function InstallFirmwarePage() {
  return (
    <RequireRole roles={['observer', 'admin']}>
      <Link to="/dispositivos" className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rain-700 hover:underline">
        <ArrowLeft className="size-4" /> Volver a Dispositivos
      </Link>
      <PageHeader
        title="Instalar el programa del nodo"
        description={`Programa para ESP32 DevKit v1 · versión ${FIRMWARE.version}. El mismo para todas las estaciones: cada equipo se diferencia por su código y clave.`}
      />
      <div className="flex flex-col gap-4">
        <Alert tone="info">
          Antes de empezar, registre el equipo en <Link className="font-semibold underline" to="/dispositivos">Dispositivos</Link> y
          tenga a mano el <strong>código</strong> y la <strong>clave</strong> que entregó la página.
        </Alert>

        <Step n={1} title="Conexiones">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className="py-1 pr-3">Componente</th><th className="py-1 pr-3">Cable</th><th className="py-1">Pin del ESP32</th></tr></thead>
            <tbody className="divide-y divide-line">
              <tr><td className="py-1.5 pr-3">Sensor del balancín (Hall o reed)</td><td className="pr-3">señal</td><td><strong>GPIO 25</strong> (D25)</td></tr>
              <tr><td className="py-1.5 pr-3" /><td className="pr-3">tierra</td><td>GND</td></tr>
              <tr><td className="py-1.5 pr-3">Sensor Hall (si tiene 3 cables)</td><td className="pr-3">alimentación</td><td>3V3</td></tr>
              <tr><td className="py-1.5 pr-3">DHT11 (opcional)</td><td className="pr-3">datos / + / −</td><td><strong>GPIO 19</strong> (D19) / 3V3 / GND</td></tr>
            </tbody>
          </table>
          <p className="text-sm text-muted">No hace falta resistencia en el sensor del balancín: el ESP32 usa la suya interna. Alimente el equipo con un cargador USB de 5 V de buena calidad.</p>
        </Step>

        <Step n={2} title="Instalar desde este computador">
          <ol className="ml-5 list-decimal space-y-1">
            <li>Conecte el ESP32 al computador con un cable USB <strong>de datos</strong> (algunos cables solo cargan).</li>
            <li>Pulse el botón y elija el puerto que aparece (por ejemplo «CP2102» o «USB Serial»).</li>
            <li>Elija <strong>Instalar</strong>. En la primera instalación, acepte <strong>borrar el equipo</strong>. Tarda 1 a 2 minutos.</li>
          </ol>
          <WebInstallButton manifest={FIRMWARE.manifest} />
          <details className="text-sm text-muted">
            <summary className="cursor-pointer font-semibold text-ink">¿No aparece ningún puerto o falla la instalación?</summary>
            <ul className="ml-5 mt-2 list-disc space-y-1">
              <li>Pruebe otro cable USB o puerto del computador.</li>
              <li>En Windows puede faltar el controlador del chip USB de la placa: busque «CP210x driver» (Silicon Labs) o «CH340 driver», según lo que diga el chip junto al conector.</li>
              <li>Si se queda en «Connecting…», mantenga apretado el botón <strong>BOOT</strong> de la placa hasta que empiece a escribir.</li>
              <li>En Linux, su usuario debe pertenecer al grupo <code>dialout</code> (luego cierre sesión y vuelva a entrar).</li>
            </ul>
          </details>
        </Step>

        <Step n={3} title="Conectarlo a internet (desde el celular)">
          <ol className="ml-5 list-decimal space-y-1">
            <li>Con el equipo encendido, el LED azul parpadea lento: está esperando configuración.</li>
            <li>En el celular, abra el WiFi y conéctese a la red <strong>SJM-Nodo-…</strong>. Se abre sola una página (si no, entre a <strong>192.168.4.1</strong>).</li>
            <li>Pulse <strong>«1. Configurar WiFi y dispositivo»</strong>, elija su red WiFi, escriba su contraseña, el <strong>código</strong> y la <strong>clave</strong> del dispositivo, y pulse <strong>Guardar</strong>.</li>
            <li>El equipo se reinicia y se conecta. En <Link className="font-semibold underline" to="/dispositivos">Dispositivos</Link> aparecerá <strong>En línea</strong> después de la primera hora en punto.</li>
          </ol>
          <p className="text-sm text-muted">Para cambiar la red WiFi o la clave más adelante: mantenga apretado el botón <strong>BOOT</strong> 3 segundos y la red SJM-Nodo-… vuelve a aparecer por 10 minutos. Si deja la clave vacía, se conserva la actual.</p>
        </Step>

        <Step n={4} title="Prueba de los 10 vuelcos">
          <p>Con el equipo conectado al computador, pulse otra vez el botón del paso 2, elija el puerto y luego <strong>«Logs & Console»</strong> (el instalador está en inglés). Vuelque el balancín <strong>10 veces</strong>, despacio, y mire la línea <em>«Pulsos desde el encendido»</em>:</p>
          <ul className="ml-5 list-disc space-y-1">
            <li><strong>10</strong> → «1 pulso por vuelco».</li>
            <li><strong>20</strong> → «2 pulsos por vuelco».</li>
          </ul>
          <p>Ajústelo en <Link className="font-semibold underline" to="/dispositivos">Dispositivos → Calibración</Link>. Sin computador, también se ve en el LED: un destello corto por cada pulso.</p>
        </Step>

        <Card>
          <CardContent className="pt-5 text-xs text-muted">
            <p>Qué hace el programa: cuenta los pulsos del balancín, cierra un intervalo a cada hora en punto (hora de internet), lo guarda en la memoria del equipo y lo envía por HTTPS verificado.
              Sin internet guarda hasta ~83 días y los envía al volver, sin duplicar. Ante un corte de luz pierde a lo más el último minuto. La temperatura y humedad del DHT11 quedan como dato técnico salvo que el sensor esté bajo abrigo.</p>
            <p className="mt-2 break-all">Archivo: <a className="underline" href={FIRMWARE.file}>{FIRMWARE.file.split('/').pop()}</a> ({mb} MB) · SHA-256 {FIRMWARE.sha256}</p>
          </CardContent>
        </Card>
      </div>
    </RequireRole>
  );
}
