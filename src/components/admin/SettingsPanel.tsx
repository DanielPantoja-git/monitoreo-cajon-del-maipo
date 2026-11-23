import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TextField } from '@/components/ui/field';
import { LoadError, Loading } from '@/components/ui/loading';
import { listSettings, updateSetting } from '@/services/admin/settingsService';
import { formatChile } from '@/utils/datetime';
import { parseDecimalCL } from '@/utils/number';

const LABEL: Record<string, string> = {
  'validation.precipitation_mm_max': 'Precipitación máxima por lectura (mm)',
  'validation.temperature_c_min': 'Temperatura mínima (°C)',
  'validation.temperature_c_max': 'Temperatura máxima (°C)',
  'validation.future_tolerance_minutes': 'Tolerancia de fechas futuras (minutos)',
};

/** Parámetros configurables (PROMPT §7): fuera de rango se marca para revisión, no se rechaza. */
export function SettingsPanel() {
  const qc = useQueryClient();
  const { data, isLoading, isError } = useQuery({ queryKey: ['admin-settings'], queryFn: listSettings });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  if (isLoading) return <Loading />;
  if (isError || !data) return <LoadError />;

  const val = (k: string) => draft[k] ?? String(data.find((d) => d.key === k)?.value ?? '').replace('.', ',');
  const save = async (key: string) => {
    setMsg(null);
    const n = parseDecimalCL(val(key));
    if (n === null) return setMsg({ tone: 'error', text: 'Valor numérico inválido.' });
    const min = parseDecimalCL(val('validation.temperature_c_min'));
    const max = parseDecimalCL(val('validation.temperature_c_max'));
    if (min !== null && max !== null && min >= max) return setMsg({ tone: 'error', text: 'La temperatura mínima debe ser menor que la máxima.' });
    if (key.endsWith('mm_max') && n <= 0) return setMsg({ tone: 'error', text: 'Debe ser mayor que 0.' });
    try {
      await updateSetting(key, n);
      setMsg({ tone: 'success', text: 'Parámetro actualizado (queda en la bitácora con el valor anterior).' });
      void qc.invalidateQueries({ queryKey: ['admin-settings'] });
      void qc.invalidateQueries({ queryKey: ['system-settings'] });
    } catch (e) {
      setMsg({ tone: 'error', text: (e as { message?: string }).message ?? 'No fue posible guardar.' });
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle>Parámetros de validación</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted">Valores fuera de estos rangos se guardan igual, pero quedan <strong>marcados para revisión</strong>. Así no se pierden datos enviados sin conexión.</p>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        {data.map((s) => (
          <div key={s.key} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <TextField label={LABEL[s.key] ?? s.key} inputMode="decimal" className="flex-1" hint={`Actualizado ${formatChile(s.updated_at)}`} value={val(s.key)} onChange={(e) => setDraft((d) => ({ ...d, [s.key]: e.target.value }))} />
            <Button variant="outline" onClick={() => save(s.key)}><Save /> Guardar</Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
