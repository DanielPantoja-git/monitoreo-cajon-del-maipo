import { CloudUpload, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSyncQueue } from '@/hooks/useSyncQueue';
import { cn } from '@/utils/cn';

/** Estado de la cola local, visible siempre en el encabezado (PROMPT §21). */
export function SyncIndicator() {
  const { pendingCount, reviewCount, ownerId } = useSyncQueue();
  if (!ownerId || (pendingCount === 0 && reviewCount === 0)) return null;
  const review = reviewCount > 0;
  return (
    <Link
      to="/pendientes"
      className={cn(
        'flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold',
        review ? 'border-warn-100 bg-warn-50 text-warn-700' : 'border-rain-100 bg-rain-50 text-rain-700',
      )}
      aria-label={`${pendingCount} registros por enviar${review ? `, ${reviewCount} requieren revisión` : ''}`}
    >
      {review ? <TriangleAlert className="size-4" /> : <CloudUpload className="size-4" />}
      {pendingCount > 0 && <span>{pendingCount} por enviar</span>}
      {review && <span>{reviewCount} en revisión</span>}
    </Link>
  );
}
