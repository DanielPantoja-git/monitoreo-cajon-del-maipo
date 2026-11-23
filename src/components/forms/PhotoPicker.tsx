import { Camera, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PhotoError, sanitizePhoto } from '@/utils/imageSanitize';

/**
 * Selección de foto opcional. La imagen se sanea en el momento (sin GPS ni
 * EXIF, tamaño reducido) y lo que se muestra es exactamente lo que se subirá.
 */
export function PhotoPicker({ value, onChange }: { value: Blob | null; onChange: (b: Blob | null) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!value) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await sanitizePhoto(file));
    } catch (e) {
      onChange(null);
      setError(e instanceof PhotoError ? e.message : 'No fue posible procesar la foto.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold">Fotografía (opcional)</span>
      {preview ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <img src={preview} alt="Vista previa de la foto que se subirá" className="max-h-48 rounded-lg border border-line object-contain" />
          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-1.5 text-sm text-ok-600">
              <ShieldCheck className="size-4" /> Ubicación y datos del teléfono eliminados
            </p>
            <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)}>
              <Trash2 /> Quitar foto
            </Button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-surface p-4 text-center text-sm text-muted hover:border-rain-500/50"
        >
          <Camera className="size-7 text-rain-500" />
          {busy ? 'Procesando foto…' : 'Tomar o elegir una foto'}
          <span className="text-xs">Se quitan automáticamente la ubicación GPS y los datos del teléfono.</span>
        </label>
      )}
      <input
        id={id}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
