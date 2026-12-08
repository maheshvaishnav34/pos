import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useState } from 'react';
import { shiftsApi } from '../api/shifts.api.js';
import { ShiftOpenForm } from '../components/ShiftOpenForm.js';
import { ShiftSummaryCard } from '../components/ShiftSummaryCard.js';
import { useShiftSession } from '../hooks/useShiftSession.js';
import type { CashierShift } from '../types/payments.types.js';

export function ShiftManagementPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canOpen = hasPermission(user, PERMISSIONS.SHIFT_OPEN);
  const canClose = hasPermission(user, PERMISSIONS.SHIFT_CLOSE);
  const [page, setPage] = useState(1);

  const { activeShift, isLoading, openShift, isOpening, closeShift, isClosing } =
    useShiftSession(outletId);

  const shiftsHistoryQuery = useQuery({
    queryKey: outletId
      ? queryKeys.payments.shifts(outletId, { page })
      : ['payments', 'shifts', 'none'],
    queryFn: () => shiftsApi.listShifts(outletId!, { page, limit: 15 }),
    enabled: Boolean(outletId),
  });

  const columns: ColumnDef<CashierShift, unknown>[] = useMemo(
    () => [
      {
        id: 'openedAt',
        header: 'Opened At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {formatInTimezone(row.original.openedAt)}
          </span>
        ),
      },
      {
        id: 'openingBalance',
        header: 'Opening Float',
        cell: ({ row }) => (
          <span className="font-medium tabular-nums">
            {formatCurrency(row.original.openingBalance)}
          </span>
        ),
      },
      {
        id: 'expectedBalance',
        header: 'Expected',
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.expectedBalance ? formatCurrency(row.original.expectedBalance) : '—'}
          </span>
        ),
      },
      {
        id: 'closingBalance',
        header: 'Counted Closing',
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.closingBalance ? formatCurrency(row.original.closingBalance) : '—'}
          </span>
        ),
      },
      {
        id: 'variance',
        header: 'Variance',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {row.original.variance ? formatCurrency(row.original.variance) : '—'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    [],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Cashier Shifts"
          description="Open and reconcile register shifts with variance tracking."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Cashier Shifts" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cashier Shifts"
        description="Manage opening cash floats, drawer counts, and shift handover reconciliations."
      />

      {isLoading ? (
        <div className="h-44 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
      ) : activeShift ? (
        <ShiftSummaryCard
          shift={activeShift}
          canClose={canClose}
          isClosing={isClosing}
          onCloseShift={closeShift}
        />
      ) : canOpen ? (
        <ShiftOpenForm onOpenShift={openShift} isOpening={isOpening} />
      ) : (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-sm text-[var(--ink-muted)]">
          No active shift open. Contact a cashier or manager with `shift.open` permission.
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--ink-primary)]">Shift History</h2>
        <DataTable
          caption="Cashier shifts history"
          columns={columns}
          data={shiftsHistoryQuery.data?.items ?? []}
          meta={shiftsHistoryQuery.data?.meta}
          isLoading={shiftsHistoryQuery.isLoading}
          onPageChange={setPage}
          emptyTitle="No shifts recorded yet"
          emptyDescription="Open a cashier shift above to begin logging register sessions."
        />
      </div>
    </div>
  );
}
