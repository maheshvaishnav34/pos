import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { formatCurrency } from '@/lib/decimal.js';
import { Tag } from 'lucide-react';
import { useCouponValidator } from '../hooks/useCouponValidator.js';

export function CouponValidatorForm({ businessId }: { businessId: string }) {
  const { code, setCode, orderAmount, setOrderAmount, validate, result, isLoading } =
    useCouponValidator(businessId);

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
      <div className="mb-3 flex items-center gap-2">
        <Tag className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
        <h3 className="text-sm font-bold text-[var(--ink-primary)]">Quick Coupon Validator</h3>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          validate();
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <div className="min-w-44 flex-1">
          <label htmlFor="cv-code" className="block text-xs font-medium">
            Coupon Code
          </label>
          <Input
            id="cv-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="WELCOME20"
            className="mt-1 uppercase"
          />
        </div>
        <div className="w-40">
          <label htmlFor="cv-amt" className="block text-xs font-medium">
            Order Subtotal (INR)
          </label>
          <Input
            id="cv-amt"
            inputMode="decimal"
            value={orderAmount}
            onChange={(e) => setOrderAmount(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
        <Button type="submit" disabled={isLoading || !code.trim()}>
          {isLoading ? 'Checking...' : 'Validate Coupon'}
        </Button>
      </form>

      {result ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {result.valid ? (
            <>
              <Badge variant="success">Eligible: {result.code}</Badge>
              <span className="font-semibold text-[var(--status-success)]">
                Discount {formatCurrency(result.discountAmount)} ({result.name})
              </span>
            </>
          ) : (
            <>
              <Badge variant="danger">Invalid / Not Eligible</Badge>
              <span className="text-[var(--status-danger)]">
                {result.reason ?? 'Coupon validation failed'}
              </span>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
