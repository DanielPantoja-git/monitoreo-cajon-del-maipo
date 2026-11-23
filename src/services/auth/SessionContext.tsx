import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { USER_QUERY_ROOTS } from '@/pwa/offline-storage/queryPersister';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/services/supabase/client';
import type { UserRole } from '@/types/domain';
import { clearCachedProfile, readCachedProfile, writeCachedProfile, type CachedProfile } from './profileCache';

/**
 * Sesión real con Supabase Auth (PROMPT §4.5):
 *  - Persistente (localStorage) y con renovación automática de tokens.
 *  - Perder la conexión NO cierra la sesión: el perfil se toma de la copia local.
 *  - El rol de la interfaz deriva del perfil del servidor; los permisos reales
 *    los aplica la base de datos (RLS) en cada operación.
 */
interface SessionState {
  loading: boolean;
  session: Session | null;
  profile: CachedProfile | null;
  /** Rol efectivo para la interfaz. 'visitor' si no hay sesión o la cuenta no está activa. */
  role: UserRole;
  isAuthenticated: boolean;
  /** Cuenta con sesión pero no habilitada (desactivada). */
  isDisabled: boolean;
  /** El perfil mostrado proviene de la copia local (sin conexión). */
  profileFromCache: boolean;
  refreshProfile: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(Boolean(supabase));
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<CachedProfile | null>(null);
  const [profileFromCache, setProfileFromCache] = useState(false);
  const queryClient = useQueryClient();

  const uid = session?.user.id ?? null;

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, role, account_status')
      .eq('id', userId)
      .maybeSingle();
    if (data) {
      writeCachedProfile(data);
      setProfile(data);
      setProfileFromCache(false);
    } else if (error) {
      // Sin conexión u otro problema: usar la copia local si existe.
      const cached = readCachedProfile(userId);
      setProfile(cached);
      setProfileFromCache(Boolean(cached));
    } else {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) {
        const cached = readCachedProfile(data.session.user.id);
        if (cached) {
          setProfile(cached);
          setProfileFromCache(true);
        }
      }
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession((prev) => {
        if (event === 'SIGNED_OUT' && prev) clearCachedProfile(prev.user.id);
        return next;
      });
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        // Datos personales (estaciones con ubicación exacta, registros) fuera del dispositivo.
        // La COLA de registros pendientes NO se borra: se envía al volver a ingresar.
        USER_QUERY_ROOTS.forEach((k) => queryClient.removeQueries({ queryKey: [k] }));
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [queryClient]);

  useEffect(() => {
    // Fuera del callback de onAuthStateChange para evitar bloqueos del cliente.
    if (uid) void loadProfile(uid);
  }, [uid, loadProfile]);

  // Al recuperar conexión, refrescar el perfil (puede haber sido desactivado).
  useEffect(() => {
    if (!uid) return;
    const onOnline = () => void loadProfile(uid);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [uid, loadProfile]);

  const value = useMemo<SessionState>(() => {
    const isActive = profile?.account_status === 'active';
    return {
      loading,
      session,
      profile,
      role: session && profile && isActive ? profile.role : 'visitor',
      isAuthenticated: Boolean(session),
      isDisabled: Boolean(session && profile?.account_status === 'disabled'),
      profileFromCache,
      refreshProfile: async () => {
        if (uid) await loadProfile(uid);
      },
    };
  }, [loading, session, profile, profileFromCache, uid, loadProfile]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession debe usarse dentro de SessionProvider');
  return ctx;
}
