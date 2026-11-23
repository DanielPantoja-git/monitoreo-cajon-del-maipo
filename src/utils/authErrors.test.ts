import { describe, expect, it } from 'vitest';
import { authErrorMessage, NEUTRAL_RESET_MESSAGE } from './authErrors';

describe('authErrorMessage', () => {
  it('credenciales inválidas: mensaje genérico (no revela si el correo existe)', () => {
    const m = authErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' });
    expect(m).toBe('Correo o contraseña incorrectos.');
    expect(m.toLowerCase()).not.toContain('no existe');
    expect(m.toLowerCase()).not.toContain('no registrado');
  });

  it('sin conexión', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toMatch(/Sin conexión/);
  });

  it('límite de intentos', () => {
    expect(authErrorMessage({ status: 429, message: 'x' })).toMatch(/Demasiados intentos/);
  });

  it('contraseña repetida y débil', () => {
    expect(authErrorMessage({ code: 'same_password' })).toMatch(/distinta/);
    expect(authErrorMessage({ code: 'weak_password' })).toMatch(/débil/);
  });

  it('error desconocido: mensaje genérico sin detalles técnicos', () => {
    expect(authErrorMessage({ message: 'duplicate key value violates unique constraint' })).toBe(
      'No fue posible completar la operación. Intente nuevamente.',
    );
    expect(authErrorMessage(undefined)).toMatch(/No fue posible/);
  });

  it('mensaje de recuperación es neutral', () => {
    expect(NEUTRAL_RESET_MESSAGE).toMatch(/^Si la dirección/);
  });
});
