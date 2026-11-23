import { requireSupabase } from '@/services/supabase/requireClient';

export const AUDIT_PAGE = 50;

export async function listAuditLogs(opts: { page: number; entity: string; actionLike: string }) {
  let q = requireSupabase()
    .from('audit_logs')
    .select('id, actor_id, action, entity_type, entity_id, metadata, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(opts.page * AUDIT_PAGE, opts.page * AUDIT_PAGE + AUDIT_PAGE - 1);
  if (opts.entity !== 'all') q = q.eq('entity_type', opts.entity);
  if (opts.actionLike.trim()) q = q.ilike('action', `%${opts.actionLike.trim()}%`);
  const { data, error, count } = await q;
  if (error) throw error;
  return { rows: data, total: count ?? 0 };
}

/** Nombres de quienes actúan (admin puede leer todos los perfiles). */
export async function listProfileNames() {
  const { data, error } = await requireSupabase().from('profiles').select('id, full_name');
  if (error) throw error;
  return new Map(data.map((p) => [p.id, p.full_name ?? 'Sin nombre']));
}

/** Descarga completa paginada (para exportar). */
export async function fetchAllRows<T>(table: 'measurements' | 'observations' | 'audit_logs', columns: string, orderBy: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await requireSupabase()
      .from(table)
      .select(columns)
      .order(orderBy, { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < 1000) return out;
  }
}
