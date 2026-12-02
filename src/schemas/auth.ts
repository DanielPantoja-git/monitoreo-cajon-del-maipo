import { z } from 'zod';

const email = z
  .string()
  .trim()
  .min(1, 'Ingrese su correo')
  .email('Revise el formato del correo (ejemplo: nombre@correo.cl)');

export const PASSWORD_MIN = 8;

const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use al menos ${PASSWORD_MIN} caracteres`)
  .max(72, 'Máximo 72 caracteres')
  .refine((v) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(v) && /\d/.test(v), 'Combine letras y números');

// Ingreso: solo exige "algo@algo". Supabase decide si la cuenta existe.
// (Permite la cuenta interna de revisión admin@admin; invitar y recuperar siguen exigiendo un correo real.)
const loginEmail = z
  .string()
  .trim()
  .min(1, 'Ingrese su correo')
  .regex(/^[^\s@]+@[^\s@]+$/, 'Revise el formato del correo (ejemplo: nombre@correo.cl)');

export const loginSchema = z.object({
  email: loginEmail,
  password: z.string().min(1, 'Ingrese su contraseña'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotSchema = z.object({ email });
export type ForgotInput = z.infer<typeof forgotSchema>;

export const setPasswordSchema = z
  .object({ password: newPassword, confirm: z.string() })
  .refine((d) => d.password === d.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden' });
export type SetPasswordInput = z.infer<typeof setPasswordSchema>;

export const profileNameSchema = z.object({
  full_name: z.string().trim().min(2, 'Ingrese al menos 2 caracteres').max(120),
});

export const inviteSchema = z.object({
  email,
  full_name: z.string().trim().max(120).optional().or(z.literal('')),
  station_ids: z.array(z.string().uuid()).min(1, 'Seleccione al menos una estación'),
});
export type InviteInput = z.infer<typeof inviteSchema>;

export const reasonSchema = z.object({
  reason: z.string().trim().min(3, 'Indique el motivo (mínimo 3 caracteres)').max(500),
});
