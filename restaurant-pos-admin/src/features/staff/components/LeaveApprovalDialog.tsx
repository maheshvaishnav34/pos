import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { Check, XCircle } from 'lucide-react';
import { useState } from 'react';
import type { LeaveRequest } from '../types/staff.types.js';

export function LeaveApprovalDialog({
  leave,
  open,
  onOpenChange,
  isBusy,
  onApprove,
  onReject,
}: {
  leave: LeaveRequest | null;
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
      title="Review Leave Request"
      size="md"
      isBusy={isBusy}
    >
      {leave ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Type</span>
              <span className="font-bold">{leave.leaveType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Dates</span>
              <span>
                {leave.fromDate} → {leave.toDate}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ink-muted)]">Status</span>
              <StatusBadge status={leave.status} />
            </div>
            <p className="border-t border-[var(--border-subtle)] pt-2 text-[var(--ink-primary)]">
              Reason: {leave.reason}
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium">Manager Comments</label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional approval note or rejection reason"
              className="mt-1"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="destructive"
              disabled={isBusy}
              onClick={() => onReject(notes.trim() || 'Rejected due to shift staffing needs')}
            >
              <XCircle className="size-4" aria-hidden="true" />
              Reject
            </Button>
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => onApprove(notes.trim() || undefined)}
            >
              <Check className="size-4" aria-hidden="true" />
              Approve
            </Button>
          </div>
        </div>
      ) : null}
    </SideDrawer>
  );
}
