import { SubscriptionLimitBanner, useNotificationSocket } from '@/features/platform/index.js';
import { ordersApi } from '@/features/orders/api/orders.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { useOfflineSyncStore } from '@/stores/offline-sync.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useEffect, useRef } from 'react';
import { Outlet } from 'react-router';
import { toast } from 'sonner';
import { Sidebar } from './Sidebar.js';
import { Topbar } from './Topbar.js';

export function AdminLayout() {
  useNotificationSocket();
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const isOnline = useOfflineSyncStore((s) => s.isOnline);
  const hydrateFromEncryptedDb = useOfflineSyncStore((s) => s.hydrateFromEncryptedDb);
  const setOnline = useOfflineSyncStore((s) => s.setOnline);
  const isReplayingRef = useRef(false);

  useEffect(() => {
    void hydrateFromEncryptedDb(outletId ?? undefined);
  }, [outletId, hydrateFromEncryptedDb]);

  useEffect(() => {
    const replayQueue = async () => {
      if (!outletId || isReplayingRef.current) return;
      const store = useOfflineSyncStore.getState();
      if (store.pendingOrders.length === 0) return;

      isReplayingRef.current = true;
      store.setSyncing(true);
      let syncedCount = 0;

      try {
        for (const entry of store.pendingOrders) {
          try {
            const res = await ordersApi.syncOfflineOrders(outletId, [entry]);
            const first = res.results[0];
            await store.markOrderResolved(entry.idempotencyKey, {
              clientTempId: entry.clientTempId,
              idempotencyKey: entry.idempotencyKey,
              status: first?.status ?? 'SYNCED',
              orderNumber: first?.orderNumber,
            });
            syncedCount += 1;
          } catch (err) {
            await store.markOrderConflict(
              entry.idempotencyKey,
              entry.clientTempId,
              parseApiError(err).message,
            );
          }
        }
        store.markSyncedNow();
        if (syncedCount > 0) {
          toast.success(`Auto-synced ${syncedCount} offline order(s)`);
        }
      } finally {
        store.setSyncing(false);
        isReplayingRef.current = false;
      }
    };

    const onOnline = () => {
      setOnline(true);
      toast.info('Internet restored — checking offline POS queue');
      void replayQueue();
    };
    const onOffline = () => {
      setOnline(false);
      toast.warning('Offline Mode active — orders will queue locally for up to 5 days');
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [outletId, setOnline]);

  return (
    <div className="flex min-h-screen bg-[var(--surface-canvas)] text-[var(--ink-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <SubscriptionLimitBanner />
        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {isOnline ? 'POS online connectivity active' : 'POS offline mode active'}
        </div>
      </div>
    </div>
  );
}
