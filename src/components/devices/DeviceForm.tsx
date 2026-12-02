import { Save, X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import {
  previewMmPerTip,
  validateDeviceForm,
  type DeviceFormErrors,
  type DeviceFormState,
} from '@/services/devices/deviceForm';
import { deviceErrorMessage, type DeviceInput, type ManageableStation } from '@/services/devices/devicesService';

const nf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 3 });

/** Alta y edición de un nodo ESP32. La base vuelve a validar todo. */
export function DeviceForm({
  initial,
  isNew,
  stations,
  onSave,
  onCancel,
}: {
  initial: DeviceFormState;
  isNew: boolean;
  stations: ManageableStation[];
  onSave: (input: DeviceInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [f, setF] = useState<DeviceFormState>(initial);
  const [errors, setErrors] = useState<DeviceFormErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof DeviceFormState>(k: K, v: DeviceFormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const mm = previewMmPerTip(f);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = validateDeviceForm(f, { isNew });
    if (r.errors) { setErrors(r.errors); return; }
    setErrors({});
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(r.input);
    } catch (err) {
      setSaveError(deviceErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-base font-bold">Identificación</legend>
        {isNew ? (
          <div className="flex flex-col gap-1">
            <Select label="Estación" value={f.station_id} onChange={(e) => set('station_id', e.target.value)} aria-invalid={Boolean(errors.station_id)}>
              <option value="">Elija…</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>{s.station_code} · {s.name}{s.is_simulated ? ' (simulada)' : ''}</option>
              ))}
            </Select>
            {errors.station_id && <p role="alert" className="text-sm font-medium text-red-700">{errors.station_id}</p>}
          </div>
        ) : (
          <p className="text-sm"><span className="font-semibold">Código:</span> {f.device_code}<br /><span className="text-muted">El código y la estación no se cambian. Para otra estación, registre otro dispositivo.</span></p>
        )}
        {isNew && (
          <TextField label="Código del dispositivo" value={f.device_code} onChange={(e) => set('device_code', e.target.value.toUpperCase())}
            error={errors.device_code} hint="Ej.: SGB-01. Letras, números y guion." autoCapitalize="characters" maxLength={32} />
        )}
        <TextField label="Nombre" value={f.name} onChange={(e) => set('name', e.target.value)} error={errors.name} placeholder="Nodo San Gabriel" maxLength={120} />
        <TextField label="Fecha de instalación (opcional)" type="date" value={f.installed_at} onChange={(e) => set('installed_at', e.target.value)} error={errors.installed_at} />
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-line p-4">
        <legend className="px-1 text-base font-bold">Pluviómetro de balancín</legend>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input type="checkbox" className="size-5" checked={f.has_rain} onChange={(e) => set('has_rain', e.target.checked)} />
          Este equipo tiene pluviómetro
        </label>
        {errors.has_rain && <p role="alert" className="text-sm font-medium text-red-700">{errors.has_rain}</p>}
        {f.has_rain && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Agua por vuelco (ml)" inputMode="decimal" value={f.ml_per_tip} onChange={(e) => set('ml_per_tip', e.target.value)}
              error={errors.ml_per_tip} hint="Promedio de varias pruebas con jeringa (ml usados ÷ vuelcos)." />
            <div className="flex flex-col gap-2">
              <Select label="Medida de la boca del embudo" value={f.funnel_mode} onChange={(e) => set('funnel_mode', e.target.value as DeviceFormState['funnel_mode'])}>
                <option value="diameter">Diámetro interior (cm)</option>
                <option value="area">Área (cm²)</option>
              </Select>
              <TextField label={f.funnel_mode === 'diameter' ? 'Diámetro interior (cm)' : 'Área (cm²)'} inputMode="decimal"
                value={f.funnel_value} onChange={(e) => set('funnel_value', e.target.value)} error={errors.funnel_value} />
            </div>
            <Select label="Pulsos por vuelco" value={f.pulses_per_tip} onChange={(e) => set('pulses_per_tip', e.target.value as '1' | '2')}>
              <option value="1">1: el contador sube 10 al voltearlo 10 veces</option>
              <option value="2">2: el contador sube 20 al voltearlo 10 veces</option>
            </Select>
            <div className="self-end rounded-lg bg-rain-50 p-3 text-sm text-navy-900" aria-live="polite">
              {mm !== null
                ? <>Cada vuelco equivale a <strong>{nf.format(mm)} mm</strong> de lluvia.{mm > 1 && ' Resolución gruesa: conviene un balancín más pequeño o un embudo más ancho.'}</>
                : 'Complete el agua por vuelco y la boca del embudo para ver los mm por vuelco.'}
            </div>
          </div>
        )}
        <p className="text-xs text-muted">El equipo envía los pulsos; el servidor los convierte a mm con estos datos. Si corrige la calibración, no hay que reinstalar el equipo (se aplica a los envíos siguientes).</p>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border border-line p-4">
        <legend className="px-1 text-base font-bold">Temperatura y humedad</legend>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input type="checkbox" className="size-5" checked={f.has_temp} onChange={(e) => set('has_temp', e.target.checked)} />
          Este equipo tiene sensor de temperatura
        </label>
        {f.has_temp && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Sensor" value={f.temp_sensor} onChange={(e) => set('temp_sensor', e.target.value)} placeholder="DHT11, SHT31, DS18B20…" maxLength={80} />
            <label className="flex min-h-11 items-center gap-3 self-end font-medium">
              <input type="checkbox" className="size-5" checked={f.shielded} onChange={(e) => set('shielded', e.target.checked)} />
              Está dentro de un abrigo con protección solar
            </label>
            {f.shielded && (
              <TextField className="sm:col-span-2" label="Abrigo" value={f.shelter} onChange={(e) => set('shelter', e.target.value)} error={errors.shelter}
                placeholder="Abrigo de platos ventilado, 1,5 m sobre el suelo" maxLength={200} />
            )}
          </div>
        )}
        <Alert tone="info">
          La temperatura se <strong>publica</strong> solo si el sensor está bajo abrigo; si no, el sol la altera y queda como dato técnico,
          igual que la humedad (visibles solo en los eventos de este dispositivo).
        </Alert>
      </fieldset>

      {saveError && <Alert tone="error">{saveError}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}><Save /> {saving ? 'Guardando…' : isNew ? 'Registrar y generar clave' : 'Guardar cambios'}</Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}><X /> Cancelar</Button>
      </div>
    </form>
  );
}
