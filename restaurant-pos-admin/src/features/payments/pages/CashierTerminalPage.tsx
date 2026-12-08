import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency, parseDecimal } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Receipt, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { invoicesApi } from '../api/invoices.api.js';
import { type CollectTenderItem, paymentsApi } from '../api/payments.api.js';
import { SplitPaymentForm } from '../components/SplitPaymentForm.js';
import { useShiftSession } from '../hooks/useShiftSession.js';
import type { PosOrderSummary } from '../types/payments.types.js';

export function CashierTerminalPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeShift } = useShiftSession(outletId);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: outletId
      ? queryKeys.payments.orders(outletId, { limit: 50 })
      : ['payments', 'orders', 'none'],
    queryFn: () => paymentsApi.listOutletOrders(outletId!, { limit: 50 }),
    enabled: Boolean(outletId),
  });

  const payableOrders = useMemo(
    () =>
      (ordersQuery.data?.items ?? []).filter(
        (o) =>
          o.status !== 'CANCELLED' && o.status !== 'VOIDED' && parseDecimal(o.balanceDue).gt(0),
      ),
    [ordersQuery.data],
  );

  const selectedOrder: PosOrderSummary | null = useMemo(
    () => payableOrders.find((o) => o.id === selectedOrderId) ?? payableOrders[0] ?? null,
    [payableOrders, selectedOrderId],
  );

  const settleMutation = useMutation({
    mutationFn: async (tenders: CollectTenderItem[]) => {
      if (!selectedOrder) throw new Error('No order selected');
      const paymentRes = await paymentsApi.collectPayment(selectedOrder.id, {
        payments: tenders,
        shiftId: activeShift?.id,
      });
      if (paymentRes.isFullyPaid) {
        const inv = await invoicesApi.generateInvoice(selectedOrder.id, {
          guestName: selectedOrder.guestName ?? undefined,
          guestPhone: selectedOrder.guestPhone ?? undefined,
        });
        return { paymentRes, invoice: inv };
      }
      return { paymentRes, invoice: null };
    },
    onSuccess: async ({ paymentRes, invoice }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(
        invoice
          ? `Payment settled & Invoice ${invoice.invoiceNumber} issued!`
          : `Partial payment collected (Balance due: ${formatCurrency(paymentRes.balanceDue)})`,
      );
      if (invoice) {
        navigate(`/cashier/invoices/${invoice.id}`);
      }
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="POS Cashier Terminal"
          description="Settle active outlet orders with single or split tenders."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="POS Cashier Terminal" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="POS Cashier Terminal"
        description="Collect single or split-tender payments and issue GST tax invoices."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/cashier/invoices">
                <Receipt className="size-4" aria-hidden="true" />
                Invoices
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void ordersQuery.refetch()}>
              <RefreshCw
                className={`size-4 ${ordersQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Orders
            </Button>
          </div>
        }
      />

      {!activeShift ? (
        <div className="rounded-2xl border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] p-5 text-sm text-[var(--status-warning)]">
          <p className="font-semibold">No Open Cashier Shift Detected</p>
          <p className="mt-1">
            Open your register shift first so all cash/UPI collections reconcile accurately.
          </p>
          <Button className="mt-3" size="sm" asChild>
            <Link to="/cashier/shift">Open Shift Now</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--ink-secondary)]">
            Orders Pending Settlement ({payableOrders.length})
          </h2>

          {payableOrders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] p-8 text-center text-sm text-[var(--ink-muted)]">
              No unsettled orders found in this outlet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {payableOrders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`w-full cursor-pointer rounded-xl border p-4 text-left transition-all ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50 shadow-xs'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--ink-primary)]">
                        {order.orderNumber}
                      </span>
                      <StatusBadge status={order.status} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-[var(--ink-secondary)]">
                      <span>
                        {order.orderType.replaceAll('_', ' ')}
                        {order.table?.tableNumber ? ` • Table ${order.table.tableNumber}` : ''}
                        {order.guestName ? ` • ${order.guestName}` : ''}
                      </span>
                      <span className="text-sm font-bold tabular-nums text-[var(--ink-primary)]">
                        Due: {formatCurrency(order.balanceDue)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7">
          {selectedOrder ? (
            <div className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[var(--ink-primary)]">
                    Settle {selectedOrder.orderNumber}
                  </h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Total {formatCurrency(selectedOrder.totalAmount)} • Paid{' '}
                    {formatCurrency(selectedOrder.paidAmount)}
                  </p>
                </div>
                <span className="text-xl font-bold tabular-nums text-[var(--brand-primary)]">
                  {formatCurrency(selectedOrder.balanceDue)}
                </span>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border-subtle)] p-3 text-xs">
                {(selectedOrder.items ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1.5 last:border-none"
                  >
                    <span>
                      {item.quantity}× {item.name}
                      {item.variantName ? ` (${item.variantName})` : ''}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  </div>
                ))}
                {(selectedOrder.taxLines ?? []).map((t) => (
                  <div key={t.id} className="flex justify-between pt-1 text-[var(--ink-muted)]">
                    <span>
                      {t.taxLabel} ({t.taxRate}%)
                    </span>
                    <span className="tabular-nums">{formatCurrency(t.taxAmount)}</span>
                  </div>
                ))}
              </div>

              <SplitPaymentForm
                orderBalanceDue={selectedOrder.balanceDue}
                isSubmitting={settleMutation.isPending}
                onSubmit={(tenders) => settleMutation.mutate(tenders)}
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-10 text-center text-sm text-[var(--ink-muted)]">
              Select an order from the left panel to collect payment.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
