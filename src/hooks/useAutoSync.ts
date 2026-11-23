import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { onSyncReport, rememberOwner, runSync } from '@/pwa/synchronization/runner';
import { useSession } from '@/services/auth/SessionContext';

/**
 * Dispara la sincronización: al abrir la app, al recuperar conexión, al volver
 * a la pestaña y cada minuto mientras haya pendientes. iOS no permite
 * sincronizar en segundo plano: por eso se reintenta en cada apertura.
 */
export function useAutoSync() {
  const { session } = useSession();
  const qc = useQueryClient();
  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) return;
    rememberOwner(uid);
    const run = () => void runSync(uid).catch(() => undefined);
    run();
    const onVisible = () => document.visibilityState === 'visible' && run();
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(run, 60_000);
    const off = onSyncReport((r) => {
      if (r.synced > 0) {
        void qc.invalidateQueries({ queryKey: ['my-measurements'] });
        void qc.invalidateQueries({ queryKey: ['my-observations'] });
        void qc.invalidateQueries({ queryKey: ['public-dataset'] });
      }
    });
    return () => {
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
      off();
    };
  }, [uid, qc]);
}
