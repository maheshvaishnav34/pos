import { apiGet, refreshAccessTokenSingleFlight } from '@/lib/api-client.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useUiStore } from '@/stores/ui.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { useEffect, type ReactNode } from 'react';

export function AuthBootstrapProvider({ children }: { children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const syncTenant = useTenantStore((s) => s.syncWithUser);
  const syncScheme = useUiStore((s) => s.syncColorSchemeFromEnvironment);

  useEffect(() => {
    let active = true;

    async function bootstrapSession() {
      const store = useAuthStore.getState();
      if (store.accessToken && store.user) {
        store.setStatus('authenticated');
        return;
      }

      try {
        await refreshAccessTokenSingleFlight();
        const me = await apiGet<AuthenticatedUser>('/auth/me');
        if (!active) return;
        useAuthStore.getState().setUser(me);
        useAuthStore.getState().setStatus('authenticated');
      } catch {
        if (!active) return;
        useAuthStore.getState().clearSession();
      }
    }

    void bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    syncTenant(user);
  }, [user, syncTenant]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'color-scheme' || event.key === null) {
        syncScheme();
      }
    };

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      // Do not clear stored explicit preference; re-resolve when in 'system' mode
      syncScheme();
    };

    window.addEventListener('storage', handleStorage);
    mediaQuery.addEventListener('change', handleMediaChange);
    return () => {
      window.removeEventListener('storage', handleStorage);
      mediaQuery.removeEventListener('change', handleMediaChange);
    };
  }, [syncScheme]);

  return <>{children}</>;
}
