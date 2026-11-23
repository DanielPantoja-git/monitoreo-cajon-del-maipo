import { MapPinned, Save, X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/field';
import { Select } from '@/components/ui/select';
import { TextareaField } from '@/components/ui/textarea-field';
import type { AdminStation, StationInput } from '@/services/admin/stationsAdmin';
import { distanceMeters, generalizeCoordinate, isInCommuneArea, MIN_PUBLIC_OFFSET_M } from '@/utils/geo';
import { parseDecimalCL } from '@/utils/number';

const STATUS_LABEL = { operational: 'En funcionamiento', maintenance: 'En mantención', out_of_service: 'Fuera de servicio', retired: 'Retirada' } as const;

type Form = Record<
  'station_code' | 'name' | 'sector' | 'description' | 'latp' | 'lonp' | 'latpub' | 'lonpub' | 'elev' | 'gauge_type' | 'cap' | 'calibration_method' | 'installation_date' | 'exposure_notes' | 'installation_notes',
  string
> & { status: StationInput['status']; elevation_verified: boolean; is_calibrated: boolean; is_active: boolean; is_public: boolean };

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).replace('.', ','));

function fromStation(s?: AdminStation): Form {
  return {
    station_code: s?.station_code ?? '',
    name: s?.name ?? '',
    sector: s?.sector ?? '',
    description: s?.description ?? '',
    latp: str(s?.latitude_private),
    lonp: str(s?.longitude_private),
    latpub: str(s?.latitude_public),
    lonpub: str(s?.longitude_public),
    elev: str(s?.elevation_m),
    gauge_type: s?.gauge_type ?? '',
    cap: str(s?.gauge_capacity_mm),
    calibration_method: s?.calibration_method ?? '',
    installation_date: s?.installation_date ?? '',
    exposure_notes: s?.exposure_notes ?? '',
    installation_notes: s?.installation_notes ?? '',
    status: s?.status ?? 'operational',
    elevation_verified: s?.elevation_verified ?? false,
    is_calibrated: s?.is_calibrated ?? false,
    is_active: s?.is_active ?? true,
    is_public: s?.is_public ?? true,
  };
}

/** Ficha de estación (PROMPT §5, §6.2). Valida y advierte sobre la privacidad de la ubicación. */
export function StationForm({
  station,
  onSave,
  onCancel,
}: {
  station?: AdminStation;
  onSave: (input: StationInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [f, setF] = useState<Form>(() => fromStation(station));
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const n = (s: string) => (s.trim() === '' ? null : parseDecimalCL(s));

  const latp = n(f.latp), lonp = n(f.lonp), latpub = n(f.latpub), lonpub = n(f.lonpub);
  const offset = latp !== null && lonp !== null && latpub !== null && lonpub !== null
    ? distanceMeters({ lat: latp, lon: lonp }, { lat: latpub, lon: lonpub })
    : null;

  const generalize = () => {
    if (latp === null || lonp === null) return;
    const g = generalizeCoordinate(latp, lonp);
    setF((p) => ({ ...p, latpub: str(g.lat), lonpub: str(g.lon) }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: typeof errors = {};
    if (!/^[A-Z0-9-]{2,20}$/.test(f.station_code)) err.station_code = 'Mayúsculas, números y guion (2 a 20)';
    if (f.name.trim().length < 2) err.name = 'Requerido';
    if (f.sector.trim().length < 2) err.sector = 'Requerido';
    if (latpub === null || !isInCommuneArea(latpub, lonpub ?? 0)) err.latpub = 'Coordenada pública inválida o fuera de la comuna';
    if (lonpub === null) err.lonpub = 'Requerida';
    if ((latp === null) !== (lonp === null)) err.latp = 'Indique latitud y longitud, o ninguna';
    if (latp !== null && lonp !== null && !isInCommuneArea(latp, lonp)) err.latp = 'Fuera de la comuna (¿falta el signo menos?)';
    if (f.cap.trim() && (n(f.cap) ?? 0) <= 0) err.cap = 'Debe ser mayor que 0';
    if (f.elev.trim() && n(f.elev) === null) err.elev = 'Número inválido';
    setErrors(err);
    if (Object.keys(err).length) return;

    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        station_code: f.station_code.trim(),
        name: f.name.trim(),
        sector: f.sector.trim(),
        description: f.description.trim() || null,
        latitude_private: latp,
        longitude_private: lonp,
        latitude_public: latpub!,
        longitude_public: lonpub!,
        elevation_m: n(f.elev),
        elevation_verified: f.elevation_verified,
        gauge_type: f.gauge_type.trim() || null,
        gauge_capacity_mm: n(f.cap),
        calibration_method: f.calibration_method.trim() || null,
        is_calibrated: f.is_calibrated,
        installation_date: f.installation_date || null,
        exposure_notes: f.exposure_notes.trim() || null,
        installation_notes: f.installation_notes.trim() || null,
        status: f.status,
        is_active: f.is_active,
        is_public: f.is_public,
      });
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : (e as { message?: string })?.message ?? 'No fue posible guardar');
    } finally {
      setSaving(false);
    }
  };

  const check = (k: 'elevation_verified' | 'is_calibrated' | 'is_active' | 'is_public', label: string) => (
    <label className="flex min-h-11 items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-rain-500" checked={f[k]} onChange={(e) => set(k, e.target.checked)} /> {label}
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField label="Código" placeholder="EST-01" value={f.station_code} error={errors.station_code} onChange={(e) => set('station_code', e.target.value.toUpperCase())} />
        <TextField label="Nombre" value={f.name} error={errors.name} onChange={(e) => set('name', e.target.value)} />
        <TextField label="Sector o localidad" value={f.sector} error={errors.sector} onChange={(e) => set('sector', e.target.value)} />
      </div>
      <TextareaField label="Descripción" value={f.description} onChange={(e) => set('description', e.target.value)} />

      <fieldset className="rounded-lg border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Ubicación</legend>
        <p className="mb-3 text-xs text-muted">
          La ubicación <strong>exacta</strong> solo la ven la administración y las personas asignadas. El público ve la ubicación <strong>generalizada</strong>.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Latitud exacta (privada)" inputMode="decimal" placeholder="-33,64123" value={f.latp} error={errors.latp} onChange={(e) => set('latp', e.target.value)} />
          <TextField label="Longitud exacta (privada)" inputMode="decimal" placeholder="-70,35347" value={f.lonp} onChange={(e) => set('lonp', e.target.value)} />
          <TextField label="Latitud pública (generalizada)" inputMode="decimal" value={f.latpub} error={errors.latpub} onChange={(e) => set('latpub', e.target.value)} />
          <TextField label="Longitud pública (generalizada)" inputMode="decimal" value={f.lonpub} error={errors.lonpub} onChange={(e) => set('lonpub', e.target.value)} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" size="sm" onClick={generalize} disabled={latp === null || lonp === null}>
            <MapPinned /> Generalizar desde la ubicación exacta
          </Button>
          {offset !== null && <span className="text-sm text-muted">Distancia entre real y pública: {Math.round(offset)} m</span>}
        </div>
        {offset !== null && offset < MIN_PUBLIC_OFFSET_M && (
          <Alert tone="warn" className="mt-3">La ubicación pública está a menos de {MIN_PUBLIC_OFFSET_M} m de la real: podría permitir identificar la vivienda.</Alert>
        )}
      </fieldset>

      <fieldset className="rounded-lg border border-line p-4">
        <legend className="px-1 text-sm font-semibold">Instrumento e instalación</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Tipo de pluviómetro" value={f.gauge_type} onChange={(e) => set('gauge_type', e.target.value)} />
          <TextField label="Capacidad (mm)" inputMode="decimal" value={f.cap} error={errors.cap} onChange={(e) => set('cap', e.target.value)} />
          <TextField label="Fecha de instalación" type="date" value={f.installation_date} onChange={(e) => set('installation_date', e.target.value)} />
          <TextField label="Elevación (m)" inputMode="decimal" value={f.elev} error={errors.elev} onChange={(e) => set('elev', e.target.value)} />
          <Select label="Estado" value={f.status} onChange={(e) => set('status', e.target.value as Form['status'])}>
            {Object.entries(STATUS_LABEL).map(([k, l]) => (<option key={k} value={k}>{l}</option>))}
          </Select>
        </div>
        <TextareaField className="mt-4" label="Método de calibración" hint="Cómo se convierte la lectura del recipiente a milímetros." value={f.calibration_method} onChange={(e) => set('calibration_method', e.target.value)} />
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <TextareaField label="Condiciones de exposición" value={f.exposure_notes} onChange={(e) => set('exposure_notes', e.target.value)} />
          <TextareaField label="Observaciones de instalación" value={f.installation_notes} onChange={(e) => set('installation_notes', e.target.value)} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-6">
          {check('is_calibrated', 'Calibración documentada')}
          {check('elevation_verified', 'Elevación verificada')}
          {check('is_active', 'Activa (acepta registros)')}
          {check('is_public', 'Visible para el público')}
        </div>
      </fieldset>

      {saveError && <Alert tone="error">{saveError}</Alert>}
      <p className="text-xs text-muted">Los cambios quedan en la bitácora con el valor anterior y el nuevo.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}><Save /> {saving ? 'Guardando…' : 'Guardar estación'}</Button>
        <Button type="button" variant="outline" onClick={onCancel}><X /> Cancelar</Button>
      </div>
    </form>
  );
}
