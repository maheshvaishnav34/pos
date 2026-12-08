import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { Check, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { RefundRecord } from '../types/payments.types.js';

export function RefundApprovalDialog({
  refund,
  open,
  onOpenChange,
  isBusy,
  onApprove,
  onReject,
}: {
  refund: RefundRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isBusy: boolean;
  onApprove: (notes?: string) => void;
  onReject: (notes: string) => void;
}) {
  const [notes, setNotes] = useState('');

  return (
    <SideDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) setNotes('');
        onOpenChange(next);
      }}
      title="Review Refund Request"
      description="Inspect refund amount and reason before approving or rejecting."
      size="md"
      isBusy={isBusy}
    >
      {refund ? (
        <div className="space-y-5">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">Status</span>
              <StatusBadge status={refund.status} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">Refund Amount</span>
              <span className="text-lg font-bold tabular-nums text-[var(--status-danger)]">
                {formatCurrency(refund.amount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">Order ID</span>
              <code className="text-xs">{refund.orderId.slice(0, 12)}</code>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--ink-muted)]">Requested</span>
              <span className="text-xs">{formatInTimezone(refund.requestedAt)}</span>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-2">
              <span className="block text-xs font-medium text-[var(--ink-muted)]">
                Cashier Reason
              </span>
              <p className="mt-1 text-sm text-[var(--ink-primary)]">{refund.reason}</p>
            </div>
          </div>

          <div>
            <label htmlFor="refund-approval-notes" className="block text-sm font-medium">
              Manager Review Notes
            </label>
            <textarea
              id="refund-approval-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional for approval; mandatory if rejecting..."
              className="mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => onReject(notes.trim() || 'Rejected by outlet manager after review')}
            >
              <XCircle className="size-4" aria-hidden="true" />
              Reject Refund
            </Button>
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => onApprove(notes.trim() || undefined)}
            >
              <Check className="size-4" aria-hidden="true" />
              {isBusy ? 'Processing...' : 'Approve Refund'}
            </Button>
          </div>
        </div>
      ) : null}
    </SideDrawer>
  );
}
