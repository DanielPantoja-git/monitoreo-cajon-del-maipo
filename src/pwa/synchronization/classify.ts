/**
 * Clasifica errores de sincronización para decidir qué hacer con el registro.
 *  network   → sin conexión: queda pendiente, se reintenta al volver la señal.
 *  auth      → sesión vencida/revocada: queda pendiente y se pide ingresar.
 *  rejected  → el servidor lo rechazó por reglas (cuenta desactivada, estación
 *              no asignada, datos inválidos): queda "requiere revisión".
 *  duplicate → ya existía (idempotencia): se considera sincronizado.
 *  retryable → error transitorio desconocido: se reintenta con espera.
 */
export type SyncErrorKind = 'network' | 'auth' | 'rejected' | 'duplicate' | 'retryable';

interface ErrLike {
  name?: string;
  code?: string;
  status?: number;
  statusCode?: string | number;
  message?: string;
}

const REJECTED_CODES = new Set(['42501', '23514', '23503', '23502', '22P02', '22007', '22008', '22003', 'P0001', 'P0002', 'PGRST204']);

export function classifySyncError(error: unknown): SyncErrorKind {
  const e = (error ?? {}) as ErrLike;
  const msg = (e.message ?? '').toLowerCase();
  const status = Number(e.status ?? e.statusCode ?? NaN);

  if (
    e.name === 'SyncTimeoutError' ||
    e.name === 'AuthRetryableFetchError' ||
    (e.name === 'TypeError' && /fetch|network|load failed/.test(msg)) ||
    /failed to fetch|networkerror|network request failed|load failed|fetch failed/.test(msg)
  )
    return 'network';
  if (e.code === '23505') return 'duplicate';
  if (
    e.code === 'PGRST301' ||
    e.code === 'PGRST303' ||
    status === 401 ||
    /jwt expired|invalid jwt|session.*(expired|missing|not found)|refresh token/.test(msg)
  )
    return 'auth';
  if ((e.code && REJECTED_CODES.has(e.code)) || /row-level security|violates|not allowed|no está|no pertenece/.test(msg) || status === 403 || status === 400)
    return 'rejected';
  return 'retryable';
}

/** Espera antes de reintentar errores transitorios: 30 s, 1, 2, 4… hasta 30 min. */
export function retryDelayMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(0, attempts - 1), 30 * 60_000);
}
