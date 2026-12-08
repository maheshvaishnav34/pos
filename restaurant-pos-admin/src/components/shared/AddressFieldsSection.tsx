import { Input } from '@/components/ui/input.js';
import { cn } from '@/lib/cn.js';
import { useId } from 'react';
import type { FieldErrors, FieldValues, Path, UseFormRegister } from 'react-hook-form';
import { FieldError } from './FieldError.js';

export interface AddressFieldsSectionProps<TFieldValues extends FieldValues> {
  register: UseFormRegister<TFieldValues>;
  errors: FieldErrors<TFieldValues>;
  streetField: Path<TFieldValues>;
  streetLabel?: string;
  cityField: Path<TFieldValues>;
  stateField: Path<TFieldValues>;
  countryField: Path<TFieldValues>;
  postalCodeField: Path<TFieldValues>;
  disabled?: boolean;
}

/**
 * Reusable international address fieldset following modern-web-guidance `autofill-address-form`
 * rules: explicit `<label htmlFor>`, `<textarea autocomplete="street-address">`, and standard
 * autocomplete tokens (`address-level2`, `address-level1`, `country-name`, `postal-code`).
 */
export function AddressFieldsSection<TFieldValues extends FieldValues>({
  register,
  errors,
  streetField,
  streetLabel = 'Street Address',
  cityField,
  stateField,
  countryField,
  postalCodeField,
  disabled = false,
}: AddressFieldsSectionProps<TFieldValues>) {
  const baseId = useId();
  const streetError = errors[streetField]?.message as string | undefined;
  const cityError = errors[cityField]?.message as string | undefined;
  const stateError = errors[stateField]?.message as string | undefined;
  const countryError = errors[countryField]?.message as string | undefined;
  const postalError = errors[postalCodeField]?.message as string | undefined;

  const streetId = `${baseId}-street`;
  const cityId = `${baseId}-city`;
  const stateId = `${baseId}-state`;
  const countryId = `${baseId}-country`;
  const postalId = `${baseId}-postal`;

  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="text-sm font-semibold text-[var(--ink-primary)]">
        Location & Address
      </legend>

      <div>
        <label
          htmlFor={streetId}
          className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
        >
          {streetLabel}
        </label>
        <textarea
          id={streetId}
          rows={2}
          autoComplete="street-address"
          placeholder="Building, street, floor, landmark"
          aria-invalid={streetError ? 'true' : undefined}
          aria-describedby={streetError ? `${streetId}-err` : undefined}
          className={cn(
            'flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
          )}
          {...register(streetField)}
        />
        <FieldError id={`${streetId}-err`} message={streetError} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={cityId}
            className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
          >
            City
          </label>
          <Input
            id={cityId}
            autoComplete="address-level2"
            placeholder="e.g. Bengaluru"
            aria-invalid={cityError ? 'true' : undefined}
            aria-describedby={cityError ? `${cityId}-err` : undefined}
            {...register(cityField)}
          />
          <FieldError id={`${cityId}-err`} message={cityError} />
        </div>

        <div>
          <label
            htmlFor={stateId}
            className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
          >
            State / Province
          </label>
          <Input
            id={stateId}
            autoComplete="address-level1"
            placeholder="e.g. Karnataka"
            aria-invalid={stateError ? 'true' : undefined}
            aria-describedby={stateError ? `${stateId}-err` : undefined}
            {...register(stateField)}
          />
          <FieldError id={`${stateId}-err`} message={stateError} />
        </div>

        <div>
          <label
            htmlFor={countryId}
            className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
          >
            Country
          </label>
          <Input
            id={countryId}
            autoComplete="country-name"
            placeholder="e.g. India"
            aria-invalid={countryError ? 'true' : undefined}
            aria-describedby={countryError ? `${countryId}-err` : undefined}
            {...register(countryField)}
          />
          <FieldError id={`${countryId}-err`} message={countryError} />
        </div>

        <div>
          <label
            htmlFor={postalId}
            className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
          >
            Postal / PIN Code
          </label>
          <Input
            id={postalId}
            autoComplete="postal-code"
            placeholder="e.g. 560001"
            aria-invalid={postalError ? 'true' : undefined}
            aria-describedby={postalError ? `${postalId}-err` : undefined}
            {...register(postalCodeField)}
          />
          <FieldError id={`${postalId}-err`} message={postalError} />
        </div>
      </div>
    </fieldset>
  );
}
