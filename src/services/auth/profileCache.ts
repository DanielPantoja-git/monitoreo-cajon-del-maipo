import type { Enums } from '@/types/database.types';

/**
 * Copia local del perfil para funcionar sin conexión (PROMPT §4.5, §8).
 * Solo datos no sensibles; el rol aquí es una ayuda de interfaz: el servidor
 * vuelve a verificar todo en cada operación.
 */
export interface CachedProfile {
  id: string;
  full_name: string | null;
  role: Enums<'user_role'>;
  account_status: Enums<'account_status'>;
}

const key = (uid: string) => `sjm.profile.${uid}`;

export function readCachedProfile(uid: string): CachedProfile | null {
  try {
    const raw = localStorage.getItem(key(uid));
    return raw ? (JSON.parse(raw) as CachedProfile) : null;
  } catch {
    return null;
  }
}

export function writeCachedProfile(p: CachedProfile) {
  try {
    localStorage.setItem(key(p.id), JSON.stringify(p));
  } catch {
    /* almacenamiento no disponible: se ignora */
  }
}

export function clearCachedProfile(uid: string) {
  try {
    localStorage.removeItem(key(uid));
  } catch {
    /* noop */
  }
}
