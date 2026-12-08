import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ManagerPinDialog({
  open,
  onOpenChange,
  title = 'Manager PIN Approval Required',
  description = 'This action exceeds your counter threshold and will be written to the immutable audit log.',
  confirmLabel = 'Authorize & Continue',
  isBusy = false,
  onAuthorize,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  confirmLabel?: string;
  isBusy?: boolean;
  onAuthorize: (payload: { pin: string; reason: string }) => void;
}) {
  const [pin, setPin] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) {
      setPin('');
      setReason('');
    }
  }, [open]);

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      isBusy={isBusy}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAuthorize({ pin, reason: reason.trim() });
        }}
        className="space-y-5"
      >
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
          <p>
            Enter the supervising Manager&rsquo;s 4–6 digit PIN and an audit reason for the ledger.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-[var(--ink-primary)]">
            Manager Approval PIN *
          </label>
          <div className="mt-2">
            <OTPInput
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              value={pin}
              onChange={setPin}
              containerClassName="flex items-center gap-2"
              render={({ slots }) => (
                <div className="flex gap-2">
                  {slots.map((slot, idx) => (
                    <div
                      key={idx}
                      className={`flex h-11 w-10 items-center justify-center rounded-xl border font-mono text-base font-bold ${
                        slot.isActive
                          ? 'border-[var(--brand-primary)] ring-2 ring-[var(--brand-primary)]/20'
                          : 'border-[var(--border-strong)]'
                      } bg-[var(--surface-card)]`}
                    >
                      {slot.char ? '•' : ''}
                    </div>
                  ))}
                </div>
              )}
            />
          </div>
        </div>

        <div>
          <label htmlFor="mgr-pin-reason" className="block text-sm font-medium">
            Approval Reason *
          </label>
          <Input
            id="mgr-pin-reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="VIP guest courtesy / Kitchen delay compensation"
            className="mt-1"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={pin.length < 4 || !reason.trim() || isBusy}>
            {isBusy ? 'Authorizing...' : confirmLabel}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
