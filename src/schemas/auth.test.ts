import { describe, expect, it } from 'vitest';
import { forgotSchema, inviteSchema, loginSchema, setPasswordSchema } from './auth';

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

describe('validación de correos', () => {
  it('el ingreso acepta la cuenta interna admin@admin y correos normales', () => {
    expect(loginSchema.safeParse({ email: 'admin@admin', password: 'admin' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: ' nombre@correo.cl ', password: 'x' }).success).toBe(true);
  });
  it('el ingreso rechaza textos que no son correos', () => {
    expect(loginSchema.safeParse({ email: 'admin', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a b@c', password: 'x' }).success).toBe(false);
  });
  it('invitar y recuperar siguen exigiendo un correo con dominio', () => {
    expect(forgotSchema.safeParse({ email: 'admin@admin' }).success).toBe(false);
    expect(inviteSchema.safeParse({ email: 'admin@admin', station_ids: ['00000000-0000-4000-8000-000000000000'] }).success).toBe(false);
  });
});
