import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { formatCurrency, parseDecimal } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { reportsApi } from '../api/reports.api.js';
import { DateRangePicker, getInitialReportRange } from '../components/DateRangePicker.js';
import { ExportButton } from '../components/ExportButton.js';

const COLORS = ['#16a34a', '#2563eb', '#9333ea', '#f97316', '#06b6d4', '#64748b'];

export function PaymentReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_EXPORT);
  const [range, setRange] = useState(getInitialReportRange);

  const summaryQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'pay-sum', { ...range })
      : ['reports', 'pay', 'none'],
    queryFn: () => reportsApi.getPaymentSummary(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  const byMethodQuery = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'pay-method', { ...range })
      : ['reports', 'method', 'none'],
    queryFn: () => reportsApi.getPaymentByMethod(outletId!, range.from, range.to),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Payment Reports" description="Tender breakdown & cash variance." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Payment Reports" />
      </div>
    );
  }

  const s = summaryQuery.data;
  const methods = byMethodQuery.data?.methods ?? [];
  const pieData = methods.map((m) => ({
    name: m.paymentMethod,
    value: parseDecimal(m.netAmount).toNumber(),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Reports"
        description="Tender split across Cash, Card, UPI, Wallet, plus refunds and void summary."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker value={range} onChange={setRange} />
            {canExport ? (
              <ExportButton
                outletId={outletId}
                reportType="PAYMENTS_SUMMARY"
                parameters={{ from: range.from, to: range.to }}
              />
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Total Collected</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {s ? formatCurrency(s.totalCollected) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Net Collected</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-success)]">
            {s ? formatCurrency(s.netCollected) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Refunded</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-danger)]">
            {s ? formatCurrency(s.totalRefunded) : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Voided</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-warning)]">
            {s ? formatCurrency(s.voidedAmount) : '—'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold">Tender Share</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={100} label>
                {pieData.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <h3 className="mb-3 text-sm font-bold">Method Breakdown</h3>
          <div className="space-y-2.5 text-xs">
            {methods.map((m) => (
              <div
                key={m.paymentMethod}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 last:border-none"
              >
                <span className="font-semibold">
                  {m.paymentMethod} ({m.transactionCount} tx)
                </span>
                <span className="font-bold tabular-nums">{formatCurrency(m.netAmount)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
