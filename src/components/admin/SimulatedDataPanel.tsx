import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TextField } from '@/components/ui/field';
import { purgeSimulatedData } from '@/services/admin/settingsService';
import { requireSupabase } from '@/services/supabase/requireClient';

const PHRASE = 'BORRAR SIMULADOS';

async function countSimulated() {
  const sb = requireSupabase();
  const [m, o, s] = await Promise.all([
    sb.from('measurements').select('id', { count: 'exact', head: true }).eq('source', 'simulated'),
    sb.from('observations').select('id', { count: 'exact', head: true }).eq('source', 'simulated'),
    sb.from('stations').select('id', { count: 'exact', head: true }).eq('is_simulated', true),
  ]);
  return { measurements: m.count ?? 0, observations: o.count ?? 0, stations: s.count ?? 0 };
}

/** Limpieza de datos de prueba sin afectar datos reales (PROMPT §20). */
export function SimulatedDataPanel() {
  const qc = useQueryClient();
  const counts = useQuery({ queryKey: ['simulated-counts'], queryFn: countSimulated });
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const purge = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await purgeSimulatedData();
      setMsg({ tone: 'success', text: `Eliminados: ${r.measurements} mediciones, ${r.observations} observaciones, ${r.stations} estaciones y ${r.devices} dispositivos simulados.` });
      setPhrase('');
      void qc.invalidateQueries();
    } catch (e) {
      setMsg({ tone: 'error', text: (e as { message?: string }).message ?? 'No fue posible eliminar.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><FlaskConical className="size-5 text-sim-700" /> Datos simulados</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-3">
        {counts.data && (
          <p className="text-sm">
            Actualmente: <strong>{counts.data.measurements}</strong> mediciones, <strong>{counts.data.observations}</strong> observaciones y <strong>{counts.data.stations}</strong> estaciones simuladas.
          </p>
        )}
        <Alert tone="warn">
          Esto elimina definitivamente <strong>solo</strong> los datos de prueba. Los datos reales no se tocan. Si una estación simulada tiene registros reales, la limpieza se detiene sin borrar nada.
        </Alert>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <TextField label={`Para confirmar, escriba: ${PHRASE}`} value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" />
        <Button variant="outline" className="self-start text-red-700" disabled={phrase !== PHRASE || busy} onClick={purge}>
          <Trash2 /> {busy ? 'Eliminando…' : 'Eliminar datos simulados'}
        </Button>
      </CardContent>
    </Card>
  );
}
