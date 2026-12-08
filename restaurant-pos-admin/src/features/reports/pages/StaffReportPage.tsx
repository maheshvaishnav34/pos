import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { reportsApi } from '../api/reports.api.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';

export function StaffReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [range, setRange] = useState(getInitialReportRange);

  const shiftQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'staff-shifts', { ...range })
      : ['reports', 'staff', 'none'],
    queryFn: () => reportsApi.getStaffShiftSummary(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  const auditQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'audit', { ...range })
      : ['reports', 'audit', 'none'],
    queryFn: () => reportsApi.getAuditLog(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Staff & Audit Reports" description="Register shifts and outlet audit." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Staff & Audit Reports" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Shifts & Outlet Audit Trail"
        description="Monitor register cash variances, cashier shift reconciliation, and sensitive audit actions."
        actions={<DateRangePicker value={range} onChange={setRange} />}
      />

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3">
        <h3 className="text-sm font-bold">Cashier Shifts ({shiftQuery.data?.totalShifts ?? 0})</h3>
        {(shiftQuery.data?.shifts ?? []).map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2 text-xs last:border-none"
          >
            <div>
              <span className="font-semibold">{s.cashierName ?? s.id.slice(0, 8)}</span>
              <span className="ml-2 text-[var(--ink-muted)]">{formatInTimezone(s.openedAt)}</span>
            </div>
            <div className="flex items-center gap-3 tabular-nums">
              <span>Opening: {formatCurrency(s.openingBalance)}</span>
              <span>Variance: {s.variance ? formatCurrency(s.variance) : '—'}</span>
              <StatusBadge status={s.status} />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-2">
        <h3 className="text-sm font-bold">Recent Audit Events ({auditQuery.data?.count ?? 0})</h3>
        {(auditQuery.data?.items ?? []).slice(0, 30).map((log) => (
          <div
            key={log.id}
            className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1.5 text-xs last:border-none"
          >
            <span>
              <code>{log.action}</code> • {log.targetType}
            </span>
            <span className="text-[var(--ink-muted)]">{formatInTimezone(log.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
