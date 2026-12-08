import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { dayEndApi } from '../api/day-end.api.js';
import { DayEndStateMachine } from '../components/DayEndStateMachine.js';
import { ExportButton } from '../components/ExportButton.js';
import { useDayEndState } from '../hooks/useDayEndState.js';

export function DayEndClosePage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canClose = hasPermission(user, PERMISSIONS.DAY_END_CLOSE);
  const canLock = hasPermission(user, PERMISSIONS.DAY_END_LOCK);
  const canReopen = hasPermission(user, PERMISSIONS.DAY_END_REOPEN);
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_EXPORT);

  const { dayEnd, isLoading, closeDay, lockDay, reopenDay, isMutating } = useDayEndState(outletId);

  const historyQuery = useQuery({
    queryKey: outletId ? queryKeys.reports.dayEndHistory(outletId, 1) : ['day-end', 'hist', 'none'],
    queryFn: () => dayEndApi.getHistory(outletId!, 1),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Day-End Close" description="End-of-day reconciliation & date locking." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Day-End Close" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Day-End Close & Business Date Lock"
        description="Transition today's business date from OPEN → CLOSED → LOCKED after register reconciliation."
        actions={
          canExport && dayEnd ? (
            <ExportButton
              outletId={outletId}
              reportType="SALES_SUMMARY"
              parameters={{ from: dayEnd.businessDate, to: dayEnd.businessDate }}
            />
          ) : null
        }
      />

      {isLoading || !dayEnd ? (
        <div className="h-44 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
      ) : (
        <DayEndStateMachine
          dayEnd={dayEnd}
          canClose={canClose}
          canLock={canLock}
          canReopen={canReopen}
          isBusy={isMutating}
          onClose={closeDay}
          onLock={() => lockDay()}
          onReopen={reopenDay}
        />
      )}

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-bold">Historical Business Dates</h3>
        {(historyQuery.data?.items ?? []).map((row) => (
          <div
            key={row.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs last:border-none"
          >
            <span className="font-mono font-semibold">{row.businessDate}</span>
            <div className="flex items-center gap-3">
              {row.cashVariance ? (
                <span className="tabular-nums">Variance: {formatCurrency(row.cashVariance)}</span>
              ) : null}
              <StatusBadge status={row.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
