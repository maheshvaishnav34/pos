import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { invoicesApi } from '../api/invoices.api.js';
import { paymentsApi } from '../api/payments.api.js';
import { refundsApi } from '../api/refunds.api.js';
import { exportInvoicePdf, InvoicePrintView } from '../components/InvoicePrintView.js';
import type { PaymentRecord } from '../types/payments.types.js';

export function InvoiceDetailPage() {
  const { id = '' } = useParams();
  const user = useAuthStore((s) => s.user);
  const canCancel = hasPermission(user, PERMISSIONS.INVOICES_CANCEL);
  const canRefund = hasPermission(user, PERMISSIONS.PAYMENTS_REFUND);
  const queryClient = useQueryClient();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [refundTarget, setRefundTarget] = useState<PaymentRecord | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [voidTarget, setVoidTarget] = useState<PaymentRecord | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const invoiceQuery = useQuery({
    queryKey: queryKeys.payments.invoiceDetail(id),
    queryFn: () => invoicesApi.getInvoice(id),
    enabled: Boolean(id),
  });

  const printMutation = useMutation({
    mutationFn: async () => {
      await invoicesApi.printInvoice(id);
      return invoicesApi.getReceipt(id);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.invoiceDetail(id) });
      window.print();
      toast.success('Invoice print recorded');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const cancelMutation = useMutation({
    mutationFn: () => invoicesApi.cancelInvoice(id, cancelReason.trim()),
    onSuccess: async () => {
      setCancelOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.invoiceDetail(id) });
      toast.success('Invoice cancelled & credit note generated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const refundMutation = useMutation({
    mutationFn: () =>
      refundsApi.requestRefund(refundTarget!.id, {
        amount: refundAmount.trim(),
        reason: refundReason.trim(),
      }),
    onSuccess: async () => {
      setRefundTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.invoiceDetail(id) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.all }),
      ]);
      toast.success('Refund request submitted for approval');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const voidMutation = useMutation({
    mutationFn: () => paymentsApi.voidPayment(voidTarget!.id, voidReason.trim()),
    onSuccess: async () => {
      setVoidTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.invoiceDetail(id) });
      toast.success('Payment voided');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (invoiceQuery.isLoading) {
    return <div className="h-64 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />;
  }

  const invoice = invoiceQuery.data;
  if (!invoice) {
    return <p className="text-sm text-[var(--ink-muted)]">Invoice not found.</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Invoice ${invoice.invoiceNumber}`}
        description={`Order ${invoice.orderNumber ?? invoice.orderId} • Status: ${invoice.status}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => exportInvoicePdf(invoice)}>
              <Download className="size-4" aria-hidden="true" />
              Export PDF
            </Button>
            <Button
              type="button"
              disabled={printMutation.isPending}
              onClick={() => printMutation.mutate()}
            >
              <Printer className="size-4" aria-hidden="true" />
              Print Receipt
            </Button>
            {canCancel && invoice.status === 'ISSUED' ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  setCancelReason('');
                  setCancelOpen(true);
                }}
              >
                <Ban className="size-4" aria-hidden="true" />
                Cancel Invoice
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <InvoicePrintView invoice={invoice} />
        </div>

        <div className="space-y-4 lg:col-span-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
            <h3 className="text-base font-bold text-[var(--ink-primary)]">
              Collected Payment Tenders
            </h3>
            <div className="mt-3 space-y-3">
              {(invoice.payments ?? []).map((payment) => (
                <div
                  key={payment.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold">{payment.paymentMethod}</span>
                      <StatusBadge status={payment.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
                      Amount: {formatCurrency(payment.amount)} • Refundable:{' '}
                      {formatCurrency(payment.refundableRemaining)}
                    </p>
                  </div>

                  {canRefund && payment.status === 'COMPLETED' ? (
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setRefundTarget(payment);
                          setRefundAmount(payment.refundableRemaining);
                          setRefundReason('');
                        }}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Refund
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => {
                          setVoidTarget(payment);
                          setVoidReason('');
                        }}
                      >
                        Void
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
              {!invoice.payments || invoice.payments.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">No payment records attached.</p>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <SideDrawer
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel Tax Invoice"
        description="Cancelling issues a credit note reference and cannot be undone."
        size="md"
        isBusy={cancelMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            cancelMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="inv-cancel-reason" className="block text-sm font-medium">
              Cancellation Reason *
            </label>
            <Input
              id="inv-cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              minLength={3}
              required
              placeholder="e.g. Incorrect GSTIN entered"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
              Back
            </Button>
            <Button type="submit" variant="destructive" disabled={cancelMutation.isPending}>
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={Boolean(refundTarget)}
        onOpenChange={(o) => !o && setRefundTarget(null)}
        title="Request Payment Refund"
        size="md"
        isBusy={refundMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            refundMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="ref-amt" className="block text-sm font-medium">
              Refund Amount (INR) *
            </label>
            <Input
              id="ref-amt"
              inputMode="decimal"
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              required
              className="mt-1 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="ref-reason" className="block text-sm font-medium">
              Reason *
            </label>
            <Input
              id="ref-reason"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              minLength={3}
              required
              placeholder="e.g. Wrong item billed"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setRefundTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={refundMutation.isPending}>
              Submit Refund Request
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={Boolean(voidTarget)}
        onOpenChange={(o) => !o && setVoidTarget(null)}
        title="Void Payment Transaction"
        size="md"
        isBusy={voidMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            voidMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="void-reason" className="block text-sm font-medium">
              Void Reason *
            </label>
            <Input
              id="void-reason"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              minLength={3}
              required
              placeholder="e.g. Duplicate tender entry"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setVoidTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={voidMutation.isPending}>
              Confirm Void
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
