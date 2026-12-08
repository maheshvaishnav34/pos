import { FieldError } from '@/components/shared/FieldError.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type {
  TaxApplicableTo,
  TaxConfig,
  UpsertTaxConfigPayload,
} from '../types/settings.types.js';

const taxRuleSchema = z.object({
  taxLabel: z.string().trim().min(2, 'Tax label must be at least 2 characters').max(80),
  rate: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, 'Enter a valid percentage (e.g., 5 or 2.50)'),
  applicableTo: z.enum(['ALL', 'FOOD', 'BEVERAGES', 'ALCOHOL']),
  isCompound: z.boolean(),
  isActive: z.boolean(),
});

type TaxFormValues = z.infer<typeof taxRuleSchema>;

export function TaxRuleForm({
  initialValue,
  isSubmitting,
  onSubmit,
  onCancel,
}: {
  initialValue?: TaxConfig | null;
  isSubmitting: boolean;
  onSubmit: (payload: UpsertTaxConfigPayload) => void;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TaxFormValues>({
    resolver: zodResolver(taxRuleSchema),
    defaultValues: {
      taxLabel: initialValue?.taxLabel ?? '',
      rate: initialValue ? String(initialValue.rate) : '2.50',
      applicableTo: initialValue?.applicableTo ?? 'ALL',
      isCompound: initialValue?.isCompound ?? false,
      isActive: initialValue?.isActive ?? true,
    },
  });

  useEffect(() => {
    reset({
      taxLabel: initialValue?.taxLabel ?? '',
      rate: initialValue ? String(initialValue.rate) : '2.50',
      applicableTo: initialValue?.applicableTo ?? 'ALL',
      isCompound: initialValue?.isCompound ?? false,
      isActive: initialValue?.isActive ?? true,
    });
  }, [initialValue, reset]);

  return (
    <form
      onSubmit={handleSubmit((values) =>
        onSubmit({
          taxLabel: values.taxLabel,
          rate: values.rate,
          applicableTo: values.applicableTo as TaxApplicableTo,
          isCompound: values.isCompound,
          isActive: values.isActive,
        }),
      )}
      className="space-y-4"
      noValidate
    >
      <div>
        <label htmlFor="tax-label" className="block text-sm font-medium text-[var(--ink-primary)]">
          Tax Label *
        </label>
        <Input id="tax-label" placeholder="CGST 2.5%" {...register('taxLabel')} className="mt-1" />
        <FieldError id="tax-label-err" message={errors.taxLabel?.message} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="tax-rate" className="block text-sm font-medium text-[var(--ink-primary)]">
            Rate (%) *
          </label>
          <Input
            id="tax-rate"
            placeholder="2.50"
            inputMode="decimal"
            {...register('rate')}
            className="mt-1 tabular-nums"
          />
          <FieldError id="tax-rate-err" message={errors.rate?.message} />
        </div>

        <div>
          <label
            htmlFor="tax-applicable"
            className="block text-sm font-medium text-[var(--ink-primary)]"
          >
            Applicable To
          </label>
          <select
            id="tax-applicable"
            {...register('applicableTo')}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="ALL">All Categories</option>
            <option value="FOOD">Food Only</option>
            <option value="BEVERAGES">Beverages Only</option>
            <option value="ALCOHOL">Alcohol Only</option>
          </select>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
        <label className="flex items-center gap-2 text-sm text-[var(--ink-primary)]">
          <input
            type="checkbox"
            {...register('isCompound')}
            className="size-4 accent-[var(--brand-primary)]"
          />
          <span>Compound Tax (applied on top of subtotal + base tax)</span>
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--ink-primary)]">
          <input
            type="checkbox"
            {...register('isActive')}
            className="size-4 accent-[var(--brand-primary)]"
          />
          <span>Active in billing & menu tax calculations</span>
        </label>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : initialValue ? 'Update Tax Rule' : 'Create Tax Rule'}
        </Button>
      </div>
    </form>
  );
}
