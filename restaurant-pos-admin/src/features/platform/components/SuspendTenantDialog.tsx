import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { useEffect, useState } from 'react';
import type { PlatformBusinessRecord } from '../types/platform.types.js';

export function SuspendTenantDialog({
  target,
  isPending,
  onClose,
  onConfirm,
}: {
  target: { business: PlatformBusinessRecord; action: 'suspend' | 'reactivate' } | null;
  isPending: boolean;
  onClose: () => void;
  onConfirm: (businessId: string, action: 'suspend' | 'reactivate', reason: string) => void;
}) {
  const [reason, setReason] = useState('');

  useEffect(() => {
    setReason('');
  }, [target]);

  const isSuspend = target?.action === 'suspend';

  return (
    <SideDrawer
      open={Boolean(target)}
      onOpenChange={(o) => !o && onClose()}
      title={isSuspend ? 'Suspend Tenant Business' : 'Reactivate Tenant Business'}
      description={target ? `${target.business.name} (${target.business.businessCode})` : undefined}
      isBusy={isPending}
    >
      {target ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onConfirm(target.business.id, target.action, reason.trim());
          }}
          className="space-y-4"
        >
          <p className="text-sm text-[var(--ink-secondary)]">
            {isSuspend
              ? 'Suspending blocks POS operations, order creation, and user logins across all outlets under this business.'
              : 'Reactivating restores API access and POS terminal sessions for this business.'}
          </p>

          <div>
            <label htmlFor="tenant-action-reason" className="block text-sm font-medium">
              Audit Reason {isSuspend ? '*' : '(Optional)'}
            </label>
            <Input
              id="tenant-action-reason"
              required={isSuspend}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={isSuspend ? 'Invoice overdue / policy violation...' : 'Payment settled'}
              className="mt-1"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={isSuspend ? 'destructive' : 'default'}
              disabled={isPending}
            >
              {isPending ? 'Processing...' : isSuspend ? 'Confirm Suspend' : 'Reactivate Business'}
            </Button>
          </div>
        </form>
      ) : null}
    </SideDrawer>
  );
}
