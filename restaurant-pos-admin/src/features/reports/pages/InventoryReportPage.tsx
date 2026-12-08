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
import { reportsApi } from '../api/reports.api.js';
import { ExportButton } from '../components/ExportButton.js';

export function InventoryReportPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canExport = hasPermission(user, PERMISSIONS.REPORTS_EXPORT);

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.reports.data(outletId, 'inv-status', {})
      : ['reports', 'inv', 'none'],
    queryFn: () => reportsApi.getInventoryStockStatus(outletId!),
    enabled: Boolean(outletId),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Inventory Reports" description="Stock valuation & low-stock items." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Inventory Reports" />
      </div>
    );
  }

  const data = query.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Valuation & Stock Report"
        description="Real-time outlet stock valuation, average costs, and reorder alerts."
        actions={
          canExport ? (
            <ExportButton
              outletId={outletId}
              reportType="INVENTORY_STATUS"
              parameters={{}}
              localRows={(data?.items ?? []) as Array<Record<string, unknown>>}
            />
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Tracked Ingredients</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{data?.totalIngredients ?? '—'}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Low Stock Count</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--status-danger)]">
            {data?.lowStockCount ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
          <p className="text-xs text-[var(--ink-muted)]">Total Stock Valuation</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">
            {data ? formatCurrency(data.totalValuation) : '—'}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs">
        <div
          tabIndex={0}
          role="region"
          aria-label="Inventory stock valuation report"
          className="pos-table-region"
        >
          <table className="text-left text-xs">
            <caption className="sr-only">Inventory stock valuation report</caption>
            <thead className="bg-[var(--surface-muted)] uppercase text-[var(--ink-secondary)]">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Ingredient
                </th>
                <th scope="col" className="px-4 py-3">
                  Current Qty
                </th>
                <th scope="col" className="px-4 py-3">
                  Reorder Level
                </th>
                <th scope="col" className="px-4 py-3">
                  Avg Cost
                </th>
                <th scope="col" className="px-4 py-3">
                  Valuation
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(data?.items ?? []).map((item) => (
                <tr key={item.ingredientId} className={item.isLowStock ? 'bg-red-500/5' : ''}>
                  <td className="px-4 py-3 font-semibold">{item.name}</td>
                  <td className="px-4 py-3 tabular-nums">
                    {item.currentQty} {item.unit}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{item.reorderLevel}</td>
                  <td className="px-4 py-3 tabular-nums">{formatCurrency(item.avgCost)}</td>
                  <td className="px-4 py-3 font-bold tabular-nums">
                    {formatCurrency(item.stockValue)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={item.isLowStock ? 'LOW_STOCK' : 'IN_STOCK'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
