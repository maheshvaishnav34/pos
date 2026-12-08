import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { formatCurrency } from '@/lib/decimal.js';
import { Check, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { PurchaseOrderRecord } from '../types/inventory.types.js';

export function PoApprovalDialog({
  po,
  open,
  onOpenChange,
  isBusy,
  onApprove,
  onCancelPo,
}: {
  po: PurchaseOrderRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isBusy: boolean;
  onApprove: () => void;
  onCancelPo: (reason: string) => void;
}) {
  const [cancelReason, setCancelReason] = useState('');

  return (
    <SideDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) setCancelReason('');
        onOpenChange(next);
      }}
      title={`Review PO ${po?.poNumber ?? ''}`}
      description="Verify ordered quantities and costs before approving."
      size="md"
      isBusy={isBusy}
    >
      {po ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Supplier</span>
              <span className="font-semibold">{po.supplier?.name ?? po.supplierId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Status</span>
              <StatusBadge status={po.status} />
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Total Value</span>
              <span className="font-bold tabular-nums">{formatCurrency(po.totalAmount)}</span>
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase text-[var(--ink-secondary)]">
              Line Items ({po.items?.length ?? 0})
            </h4>
            {(po.items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
              >
                <span>
                  {item.ingredient?.name ?? item.ingredientId} ({item.orderedQty} {item.unit})
                </span>
                <span className="font-semibold tabular-nums">{formatCurrency(item.totalCost)}</span>
              </div>
            ))}
          </div>

          <div>
            <label htmlFor="po-cancel-reason" className="block text-xs font-medium">
              Cancel Reason (only required if rejecting/cancelling)
            </label>
            <Input
              id="po-cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Incorrect unit price quoted"
              className="mt-1"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => onCancelPo(cancelReason.trim() || 'Cancelled during review')}
            >
              <XCircle className="size-4" aria-hidden="true" />
              Cancel PO
            </Button>
            <Button type="button" disabled={isBusy} onClick={onApprove}>
              <Check className="size-4" aria-hidden="true" />
              {isBusy ? 'Approving...' : 'Approve PO'}
            </Button>
          </div>
        </div>
      ) : null}
    </SideDrawer>
  );
}
