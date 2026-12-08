import { GlobalCommandPalette } from '@/components/shared/GlobalCommandPalette.js';
import { Button } from '@/components/ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.js';
import { HEALTH_POLL_INTERVAL_MS } from '@/config/constants.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { NotificationBell } from '@/features/platform/index.js';
import { apiGet, apiPost } from '@/lib/api-client.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useOfflineSyncStore } from '@/stores/offline-sync.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useUiStore } from '@/stores/ui.store.js';
import type { HealthStatus } from '@/types/health.types.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, LogOut, Menu, Moon, Shield, Sun, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { OutletBusinessSwitcher } from './OutletBusinessSwitcher.js';
import { SyncStatusDrawer } from './SyncStatusDrawer.js';
import { WorkspaceSwitcher } from './WorkspaceSwitcher.js';

export function Topbar() {
  const user = useAuthStore((s) => s.user);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const canViewDayEnd = hasPermission(user, PERMISSIONS.DAY_END_VIEW);
  const clearSession = useAuthStore((s) => s.clearSession);
  const resetTenant = useTenantStore((s) => s.reset);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const resolvedDark = useUiStore((s) => s.resolvedDark);
  const toggleColorScheme = useUiStore((s) => s.toggleColorScheme);
  const isOnline = useOfflineSyncStore((s) => s.isOnline);
  const setOnline = useOfflineSyncStore((s) => s.setOnline);
  const pendingCount = useOfflineSyncStore((s) => s.pendingOrders.length);
  const failedPrintsCount = useOfflineSyncStore((s) => s.failedPrints.length);
  const [syncDrawerOpen, setSyncDrawerOpen] = useState(false);

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [setOnline]);

  const healthQuery = useQuery({
    queryKey: queryKeys.health,
    queryFn: () => apiGet<HealthStatus>('/health'),
    refetchInterval: HEALTH_POLL_INTERVAL_MS,
    retry: 1,
  });

  const dayEndQuery = useQuery({
    queryKey: outletId ? queryKeys.reports.dayEndCurrent(outletId) : ['day-end', 'none'],
    queryFn: () =>
      apiGet<{ businessDate?: string; status?: string }>(`/outlets/${outletId}/day-end/current`),
    enabled: Boolean(outletId && canViewDayEnd && user),
    retry: false,
  });

  const isHealthy =
    isOnline &&
    healthQuery.data?.status === 'ok' &&
    healthQuery.data.checks.database.status === 'up';

  const handleLogout = async () => {
    try {
      await apiPost<{ loggedOut: boolean }>('/auth/logout', { allSessions: false });
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearSession();
      resetTenant();
      queryClient.clear();
      toast.success('Signed out successfully');
      navigate('/login', { replace: true });
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open navigation menu"
          aria-controls="mobile-navigation-drawer"
          aria-expanded={mobileNavOpen}
          onClick={() => setMobileNavOpen(true)}
          className="lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
        <OutletBusinessSwitcher />
        <WorkspaceSwitcher />
        {outletId && dayEndQuery.data?.businessDate ? (
          <Link
            to="/reports/day-end"
            className="hidden items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--border-strong)] lg:inline-flex"
            title="Active Business Date"
          >
            <Calendar className="size-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span className="font-mono">{String(dayEndQuery.data.businessDate).slice(0, 10)}</span>
            <span className="rounded bg-emerald-100 px-1 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              {dayEndQuery.data.status ?? 'OPEN'}
            </span>
          </Link>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <GlobalCommandPalette />
        <button
          type="button"
          onClick={() => setSyncDrawerOpen(true)}
          title={
            healthQuery.isError
              ? 'Backend unreachable — click to open offline sync queue'
              : `API: ${healthQuery.data?.status ?? 'checking'} | DB: ${healthQuery.data?.checks.database.status ?? 'checking'}`
          }
          className="hidden cursor-pointer items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] transition hover:border-[var(--border-strong)] sm:inline-flex"
        >
          <span
            className={`size-2 rounded-full ${
              !isOnline
                ? 'bg-amber-500'
                : healthQuery.isLoading
                  ? 'bg-amber-400 animate-pulse'
                  : isHealthy
                    ? 'bg-emerald-500'
                    : 'bg-red-500'
            }`}
            aria-hidden="true"
          />
          <span>
            {pendingCount + failedPrintsCount > 0
              ? `Sync Queue (${pendingCount + failedPrintsCount})`
              : !isOnline
                ? 'Offline Cache'
                : healthQuery.isLoading
                  ? 'Checking API'
                  : isHealthy
                    ? 'API Healthy'
                    : 'API Degraded'}
          </span>
        </button>
        <SyncStatusDrawer open={syncDrawerOpen} onOpenChange={setSyncDrawerOpen} />

        <Button
          variant="ghost"
          size="icon"
          onClick={toggleColorScheme}
          aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {resolvedDark ? (
            <Sun className="size-4.5" aria-hidden="true" />
          ) : (
            <Moon className="size-4.5" aria-hidden="true" />
          )}
        </Button>

        {user ? <NotificationBell /> : null}
        {user ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2 rounded-full pl-2 pr-3">
                <span className="flex size-6 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] text-xs font-bold text-[var(--brand-primary)]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-28 truncate text-xs font-semibold sm:inline">
                  {user.name}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold text-[var(--ink-primary)]">
                    {user.name}
                  </span>
                  <span className="text-xs font-normal text-[var(--ink-muted)]">{user.email}</span>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to="/profile">
                  <User className="size-4" aria-hidden="true" />
                  Profile & Security
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                <Shield className="size-4" aria-hidden="true" />
                {user.isSuperAdmin
                  ? 'Platform Super Admin'
                  : `${user.roles[0]?.name ?? 'Authenticated User'}`}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => void handleLogout()}
                className="text-[var(--status-danger)]"
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign Out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </header>
  );
}
