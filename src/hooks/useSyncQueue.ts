import { useCallback, useEffect, useState } from 'react';
import { listByOwner, ownersWithUnsynced, subscribeQueue, type QueueItem } from '@/pwa/offline-storage/queue';
import { lastOwner } from '@/pwa/synchronization/runner';
import { useSession } from '@/services/auth/SessionContext';

/** Cola local del usuario actual (o del último usuario, si la sesión expiró). */
export function useSyncQueue() {
  const { session } = useSession();
  const ownerId = session?.user.id ?? lastOwner();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [otherOwners, setOtherOwners] = useState(0);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    try {
      setItems(ownerId ? await listByOwner(ownerId) : []);
      const owners = await ownersWithUnsynced();
      setOtherOwners(owners.filter((o) => o !== ownerId).length);
    } catch {
      setItems([]);
    } finally {
      setLoaded(true);
    }
  }, [ownerId]);

  useEffect(() => {
    void reload();
    const off = subscribeQueue(() => void reload());
    return () => {
      off();
    };
  }, [reload]);

  const unsynced = items.filter((i) => i.status !== 'synced');
  return {
    ownerId,
    loaded,
    items,
    unsynced,
    pendingCount: unsynced.filter((i) => i.status === 'pending' || i.status === 'syncing' || i.status === 'error').length,
    reviewCount: unsynced.filter((i) => i.status === 'needs_review').length,
    otherOwners,
    hasSession: Boolean(session),
  };
}
