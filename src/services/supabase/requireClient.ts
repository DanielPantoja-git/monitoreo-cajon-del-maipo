import { supabase } from './client';

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super('La conexión con el servidor no está configurada (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
  }
}

export function requireSupabase() {
  if (!supabase) throw new SupabaseNotConfiguredError();
  return supabase;
}
