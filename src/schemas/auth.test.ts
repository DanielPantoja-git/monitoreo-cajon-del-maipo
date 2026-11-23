import { describe, expect, it } from 'vitest';
import { inviteSchema, loginSchema, setPasswordSchema } from './auth';

describe('esquemas de autenticación', () => {
  it('login exige correo válido y contraseña', () => {
    expect(loginSchema.safeParse({ email: 'a@b.cl', password: 'x' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'no-es-correo', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.cl', password: '' }).success).toBe(false);
  });

  it('nueva contraseña: largo mínimo, letras y números, confirmación', () => {
    expect(setPasswordSchema.safeParse({ password: 'abc12345', confirm: 'abc12345' }).success).toBe(true);
    expect(setPasswordSchema.safeParse({ password: 'abc123', confirm: 'abc123' }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ password: 'abcdefgh', confirm: 'abcdefgh' }).success).toBe(false);
    expect(setPasswordSchema.safeParse({ password: 'abc12345', confirm: 'abc12346' }).success).toBe(false);
  });

  it('invitación exige al menos una estación', () => {
    expect(inviteSchema.safeParse({ email: 'a@b.cl', station_ids: [] }).success).toBe(false);
    expect(
      inviteSchema.safeParse({ email: 'a@b.cl', station_ids: ['3f2b8c1e-1d2a-4b3c-9d4e-5f6a7b8c9d0e'] }).success,
    ).toBe(true);
  });
});
