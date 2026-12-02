import { Usb } from 'lucide-react';
import { createElement, useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

/** ¿El navegador puede hablar con el ESP32 por USB? (Web Serial: Chrome, Edge y Firefox recientes en computador) */
export const webSerialSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator;

/**
 * Botón de ESP Web Tools. La librería se carga solo en esta página
 * (no aumenta el peso del resto del sitio).
 */
export function WebInstallButton({ manifest }: { manifest: string }) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const supported = webSerialSupported();

  useEffect(() => {
    if (!supported) return;
    import('esp-web-tools/dist/install-button.js').then(() => setReady(true), () => setFailed(true));
  }, [supported]);

  if (!supported) {
    return (
      <Alert tone="warn">
        Este navegador no puede instalar el programa. Abra esta página en un <strong>computador</strong> con
        <strong> Google Chrome</strong>, <strong>Microsoft Edge</strong> o <strong>Firefox</strong> actualizado
        (no funciona en celulares ni en Safari).
      </Alert>
    );
  }
  if (failed) return <Alert tone="error">No se pudo cargar el instalador. Revise la conexión a internet y recargue la página.</Alert>;
  if (!ready) return <p className="text-sm text-muted">Preparando el instalador…</p>;

  return createElement(
    'esp-web-install-button',
    { manifest },
    <Button slot="activate" type="button" className="min-h-12 text-base">
      <Usb /> Conectar e instalar en el ESP32
    </Button>,
  );
}
