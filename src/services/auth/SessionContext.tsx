import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { UserRole } from '@/types/domain';

/**
 * Contexto de sesión. En Fase 1 todos son VISITANTES: no hay autenticación.
 * La "vista previa de rol" existe solo en desarrollo para revisar la
 * navegación; no otorga ningún permiso real. Los permisos reales se
 * aplicarán en el servidor (RLS + funciones) en la Fase 3.
 */
interface SessionState {
  role: UserRole;
  isAuthenticated: boolean;
  /** Solo disponible en desarrollo. */
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const value = useMemo<SessionState>(() => {
    const effective = import.meta.env.DEV && previewRole ? previewRole : 'visitor';
    return {
      role: effective,
      isAuthenticated: false,
      previewRole: import.meta.env.DEV ? previewRole : null,
      setPreviewRole,
    };
  }, [previewRole]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession debe usarse dentro de SessionProvider');
  return ctx;
}
