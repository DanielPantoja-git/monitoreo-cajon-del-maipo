import { Check, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { INGEST_PATH } from '@/services/devices/devicesService';

const SERVER = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sin permiso de portapapeles: la persona puede seleccionar el texto */
    }
  };
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex items-stretch gap-2">
        <output className={`min-h-11 flex-1 select-all break-all rounded-lg border border-line bg-surface px-3 py-2.5 ${mono ? 'font-mono text-[0.95rem]' : ''}`}>
          {value}
        </output>
        <Button type="button" variant="outline" size="icon" onClick={copy} aria-label={`Copiar ${label.toLowerCase()}`}>
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

/**
 * Muestra la clave del dispositivo UNA sola vez (la base guarda solo su hash).
 * No se puede cerrar sin confirmar que se guardó.
 */
export function CredentialPanel({
  deviceCode,
  secret,
  rotated = false,
  onDone,
}: {
  deviceCode: string;
  secret: string;
  rotated?: boolean;
  onDone: () => void;
}) {
  const [saved, setSaved] = useState(false);
  return (
    <Card className="border-rain-500/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><KeyRound className="size-5" /> {rotated ? 'Clave nueva' : 'Dispositivo registrado'}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Alert tone="warn">
          <strong>Esta clave se muestra una sola vez.</strong> Cópiela ahora y guárdela en un lugar seguro: la
          necesitará al configurar el ESP32. Si la pierde, genere una clave nueva (la anterior deja de funcionar).
          {rotated && ' La clave anterior ya no funciona: configure el equipo con esta.'}
        </Alert>
        <CopyRow label="Código del dispositivo" value={deviceCode} />
        <CopyRow label="Clave" value={secret} />
        <CopyRow label="Servidor" value={SERVER} />
        <p className="text-sm">Siguiente paso: <Link className="font-semibold underline" to="/dispositivos/instalar" target="_blank">instalar el programa en el ESP32</Link> (se abre en otra pestaña para no perder esta clave).</p>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">Probar antes de instalar (para personal técnico)</summary>
          <p className="mt-2 text-muted">
            Con el simulador del repositorio se puede comprobar el código y la clave sin el equipo. Las lecturas de prueba
            quedarán registradas en la estación: revíselas o pida a la administración que las rechace.
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-navy-950 p-3 text-xs text-white">
{`SJM_URL=${SERVER} DEVICE_CODE=${deviceCode} \\
DEVICE_KEY=<la clave> node scripts/esp32-simulator/simulator.mjs --hours 1`}
          </pre>
          <p className="mt-1 text-xs text-muted">Destino de los envíos: {SERVER}{INGEST_PATH}</p>
        </details>
        <label className="flex min-h-11 items-center gap-3 text-[0.95rem] font-medium">
          <input type="checkbox" className="size-5" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          Ya guardé el código y la clave
        </label>
        <div>
          <Button onClick={onDone} disabled={!saved}>Listo</Button>
        </div>
      </CardContent>
    </Card>
  );
}
