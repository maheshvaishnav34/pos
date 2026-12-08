import { AlertTriangle, X } from 'lucide-react';
import { Link } from 'react-router';
import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useSubscriptionLimit } from '../hooks/useSubscriptionLimit.js';

export function SubscriptionLimitBanner() {
  const { limitDetail, dismissLimitBanner } = useSubscriptionLimit();
  const user = useAuthStore((s) => s.user);
  const canUpgradePlan = hasPermission(user, PERMISSIONS.PLATFORM_SUBSCRIPTIONS);

  if (!limitDetail) return null;

  return (
    <div
      role="alert"
      className="border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertTriangle
            className="size-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="font-medium">
            {limitDetail.message}
            {limitDetail.limitType && typeof limitDetail.limit === 'number' ? (
              <span className="ml-2 font-mono text-xs opacity-80">
                ({limitDetail.limitType}: {limitDetail.currentUsage ?? 0}/{limitDetail.limit})
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {canUpgradePlan ? (
            <Link
              to="/platform/plans"
              className="rounded-lg bg-amber-900 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950"
            >
              Manage Plans
            </Link>
          ) : null}
          <button
            type="button"
            onClick={dismissLimitBanner}
            aria-label="Dismiss subscription limit notice"
            className="rounded-lg p-1 hover:bg-amber-200/60 dark:hover:bg-amber-800/60"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
