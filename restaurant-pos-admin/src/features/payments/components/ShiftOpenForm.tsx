import { FieldError } from '@/components/shared/FieldError.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { toDecimalString } from '@/lib/decimal.js';
import { isValidNonNegativeMoneyString } from '@/lib/money.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

const openShiftSchema = z.object({
  openingBalance: z
    .string()
    .trim()
    .refine(isValidNonNegativeMoneyString, 'Enter a valid decimal float (e.g. 2000.00)'),
});

type OpenShiftValues = z.infer<typeof openShiftSchema>;

export function ShiftOpenForm({
  onOpenShift,
  isOpening,
}: {
  onOpenShift: (payload: { openingBalance: string }) => void;
  isOpening: boolean;
}) {
  const form = useForm<OpenShiftValues>({
    resolver: zodResolver(openShiftSchema),
    defaultValues: { openingBalance: '2000.00' },
  });

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-xs">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
          <KeyRound className="size-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[var(--ink-primary)]">Open Cashier Shift</h2>
          <p className="text-xs text-[var(--ink-muted)]">
            Enter opening cash float in drawer before collecting POS payments.
          </p>
        </div>
      </div>

      <form
        onSubmit={form.handleSubmit((vals) =>
          onOpenShift({ openingBalance: toDecimalString(vals.openingBalance) }),
        )}
        className="space-y-4"
      >
        <div>
          <label htmlFor="opening-balance" className="block text-sm font-medium">
            Opening Cash Float (INR) *
          </label>
          <Input
            id="opening-balance"
            inputMode="decimal"
            {...form.register('openingBalance')}
            placeholder="2000.00"
            className="mt-1 tabular-nums"
          />
          <FieldError
            id="opening-balance-err"
            message={form.formState.errors.openingBalance?.message}
          />
        </div>

        <Button type="submit" disabled={isOpening} className="w-full">
          {isOpening ? 'Opening Shift...' : 'Open Shift & Start Register'}
        </Button>
      </form>
    </div>
  );
}
