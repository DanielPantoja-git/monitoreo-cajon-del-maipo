/**
 * Traduce errores de Supabase Auth a mensajes claros en español.
 * Regla (PROMPT §4.7): ningún mensaje revela si un correo ajeno está registrado.
 */
interface AuthLikeError {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

export function authErrorMessage(error: unknown): string {
  const e = (error ?? {}) as AuthLikeError;
  const code = e.code ?? '';
  const msg = (e.message ?? '').toLowerCase();

  if (
    e.name === 'AuthRetryableFetchError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed')
  ) {
    return 'Sin conexión a internet. Intente nuevamente cuando tenga señal.';
  }
  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'Correo o contraseña incorrectos.';
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Su cuenta aún no está activada. Use el enlace de invitación que recibió por correo.';
  }
  if (code === 'user_banned') {
    return 'Su cuenta está desactivada. Contacte a la administración.';
  }
  if (code.includes('rate_limit') || e.status === 429 || msg.includes('rate limit')) {
    return 'Demasiados intentos. Espere unos minutos antes de volver a intentar.';
  }
  if (code === 'same_password' || msg.includes('should be different')) {
    return 'La nueva contraseña debe ser distinta de la anterior.';
  }
  if (code === 'weak_password' || msg.includes('password should')) {
    return 'La contraseña es demasiado débil. Use al menos 8 caracteres, combinando letras y números.';
  }
  if (code === 'session_not_found' || code === 'refresh_token_not_found' || msg.includes('jwt expired')) {
    return 'Su sesión expiró. Ingrese nuevamente.';
  }
  return 'No fue posible completar la operación. Intente nuevamente.';
}

/** Mensaje neutral para recuperación de contraseña (no revela existencia del correo). */
export const NEUTRAL_RESET_MESSAGE =
  'Si la dirección corresponde a una cuenta, recibirá un correo con instrucciones en los próximos minutos. Revise también la carpeta de spam.';
