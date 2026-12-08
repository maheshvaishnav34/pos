import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { LowStockAlert } from '../components/LowStockAlert.js';
import { useInventoryAlerts } from '../hooks/useInventoryAlerts.js';
import type { StockAlertRecord } from '../types/inventory.types.js';

export function StockAlertsPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canAck = hasPermission(user, PERMISSIONS.STOCK_ALERTS_ACKNOWLEDGE);

  const { alerts, unacknowledgedCount, isLoading, acknowledgeAlert, isAcknowledging } =
    useInventoryAlerts(outletId);

  const columns: ColumnDef<StockAlertRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'ingredient',
        header: 'Ingredient',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">
              {row.original.ingredient?.name ?? row.original.ingredientId}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.ingredient?.code ?? ''}</p>
          </div>
        ),
      },
      {
        id: 'type',
        header: 'Alert Type',
        cell: ({ row }) => <StatusBadge status={row.original.alertType} />,
      },
      {
        id: 'qty',
        header: 'Current / Threshold',
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums">
            {row.original.currentQty} / {row.original.thresholdQty}
          </span>
        ),
      },
      {
        id: 'created',
        header: 'Triggered At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canAck && !row.original.isAcknowledged ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isAcknowledging}
                onClick={() => acknowledgeAlert({ alertId: row.original.id })}
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Acknowledge
              </Button>
            </div>
          ) : null,
      },
    ],
    [canAck, acknowledgeAlert, isAcknowledging],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Stock Alerts" description="Monitor low-stock and expiry warnings." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Stock Alerts" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Alerts"
        description="Real-time low stock, out-of-stock, and expiry threshold notifications (polled every 60s)."
      />
      <LowStockAlert count={unacknowledgedCount} />

      {unacknowledgedCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>
              <strong>AI Reorder Suggestion:</strong> {unacknowledgedCount} ingredient(s) are below
              reorder level. Recommended action: create a restock Purchase Order.
            </span>
          </div>
          <Button type="button" size="sm" variant="outline" asChild>
            <Link to="/inventory/purchase-orders">Draft Purchase Order</Link>
          </Button>
        </div>
      ) : null}

      <DataTable
        caption="Outlet stock alerts"
        columns={columns}
        data={alerts}
        isLoading={isLoading}
        emptyTitle="All stock levels healthy"
        emptyDescription="No unacknowledged low-stock alerts remain in this outlet."
      />
    </div>
  );
}
