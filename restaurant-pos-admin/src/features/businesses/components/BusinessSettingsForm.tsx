import { AddressFieldsSection } from '@/components/shared/AddressFieldsSection.js';
import { FieldError } from '@/components/shared/FieldError.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { COMMON_TIMEZONES, CURRENCY_OPTIONS } from '@/config/constants.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { cn } from '@/lib/cn.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { BusinessSettings } from '@/types/business.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Lock } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { businessesApi } from '../api/businesses.api.js';
import {
  businessSettingsSchema,
  type BusinessSettingsFormValues,
  toUpdateBusinessSettingsPayload,
} from '../schemas/business.schema.js';

const SETTINGS_FIELDS: readonly (keyof BusinessSettingsFormValues)[] = [
  'displayName',
  'logo',
  'contactEmail',
  'contactPhone',
  'website',
  'registeredAddress',
  'city',
  'state',
  'country',
  'postalCode',
  'defaultCurrency',
  'timezone',
  'taxRegistrationNumber',
  'taxRegistrationLabel',
];

function settingsToFormValues(settings: BusinessSettings): BusinessSettingsFormValues {
  return {
    displayName: settings.displayName ?? '',
    logo: settings.logo ?? '',
    contactEmail: settings.contactEmail ?? '',
    contactPhone: settings.contactPhone ?? '',
    website: settings.website ?? '',
    registeredAddress: settings.registeredAddress ?? '',
    city: settings.city ?? '',
    state: settings.state ?? '',
    country: settings.country ?? '',
    postalCode: settings.postalCode ?? '',
    defaultCurrency: settings.defaultCurrency || 'INR',
    timezone: settings.timezone || 'Asia/Kolkata',
    taxRegistrationNumber: settings.taxRegistrationNumber ?? '',
    taxRegistrationLabel: settings.taxRegistrationLabel ?? '',
    preferencesJson: settings.preferences ? JSON.stringify(settings.preferences, null, 2) : '',
  };
}

export interface BusinessSettingsFormProps {
  businessId: string;
}

export function BusinessSettingsForm({ businessId }: BusinessSettingsFormProps) {
  const user = useAuthStore((s) => s.user);
  const canManageSettings = hasPermission(user, PERMISSIONS.SETTINGS_MANAGE);
  const queryClient = useQueryClient();
  const baseId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: queryKeys.businesses.settings(businessId),
    queryFn: () => businessesApi.getSettings(businessId),
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<BusinessSettingsFormValues>({
    resolver: zodResolver(businessSettingsSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      displayName: '',
      logo: '',
      contactEmail: '',
      contactPhone: '',
      website: '',
      registeredAddress: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      defaultCurrency: 'INR',
      timezone: 'Asia/Kolkata',
      taxRegistrationNumber: '',
      taxRegistrationLabel: '',
      preferencesJson: '',
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      reset(settingsToFormValues(settingsQuery.data));
    }
  }, [settingsQuery.data, reset]);

  const mutation = useMutation({
    mutationFn: (values: BusinessSettingsFormValues) =>
      businessesApi.updateSettings(businessId, toUpdateBusinessSettingsPayload(values)),
    onSuccess: async (updated) => {
      reset(settingsToFormValues(updated));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.settings(businessId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.detail(businessId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success('Business settings updated');
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(applyServerFieldErrors(apiErr, setError, SETTINGS_FIELDS));
    },
  });

  if (settingsQuery.isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <div className="h-8 w-48 animate-pulse rounded bg-[var(--surface-muted)]" />
          <div className="h-24 w-full animate-pulse rounded bg-[var(--surface-muted)]" />
        </CardContent>
      </Card>
    );
  }

  if (settingsQuery.isError) {
    const apiErr = parseApiError(settingsQuery.error);
    return (
      <Card>
        <CardContent className="flex items-center gap-3 p-6 text-sm text-[var(--status-danger)]">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{apiErr.message}</span>
        </CardContent>
      </Card>
    );
  }

  const readOnly = !canManageSettings || mutation.isPending;

  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => {
        if (!canManageSettings) return;
        setServerError(null);
        mutation.mutate(values);
      })}
      className="space-y-6"
    >
      {!canManageSettings ? (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-secondary)]">
          <Lock className="size-4 shrink-0" aria-hidden="true" />
          <span>
            You have view-only access. <code>settings.manage</code> permission is required to save
            changes.
          </span>
        </div>
      ) : null}

      {serverError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3 text-sm text-[var(--status-danger)]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Locale, Currency & Tax Defaults</CardTitle>
          <CardDescription>
            Business-wide billing currency, IANA timezone, and statutory tax label.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <fieldset disabled={readOnly} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-currency`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Default Currency <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Controller
                control={control}
                name="defaultCurrency"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                    <SelectTrigger
                      id={`${baseId}-currency`}
                      aria-invalid={errors.defaultCurrency ? 'true' : undefined}
                    >
                      <SelectValue placeholder="Select currency" />
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCY_OPTIONS.map((item) => (
                        <SelectItem key={item.code} value={item.code}>
                          {item.label}
                        </SelectItem>
                      ))}
                      {!CURRENCY_OPTIONS.some((item) => item.code === field.value) &&
                      field.value ? (
                        <SelectItem value={field.value}>{field.value}</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError id={`${baseId}-currency-err`} message={errors.defaultCurrency?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-tz`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Timezone (IANA) <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-tz`}
                list={`${baseId}-tz-list`}
                required
                placeholder="Asia/Kolkata"
                aria-invalid={errors.timezone ? 'true' : undefined}
                aria-describedby={errors.timezone ? `${baseId}-tz-err` : undefined}
                {...register('timezone')}
              />
              <datalist id={`${baseId}-tz-list`}>
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
              <FieldError id={`${baseId}-tz-err`} message={errors.timezone?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-tax-label`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Tax Label
              </label>
              <Input
                id={`${baseId}-tax-label`}
                placeholder="GSTIN, VAT, TRN"
                aria-invalid={errors.taxRegistrationLabel ? 'true' : undefined}
                aria-describedby={
                  errors.taxRegistrationLabel ? `${baseId}-tax-label-err` : undefined
                }
                {...register('taxRegistrationLabel')}
              />
              <FieldError
                id={`${baseId}-tax-label-err`}
                message={errors.taxRegistrationLabel?.message}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-tax-num`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Tax Registration Number
              </label>
              <Input
                id={`${baseId}-tax-num`}
                placeholder="29AABCS1429B1ZS"
                aria-invalid={errors.taxRegistrationNumber ? 'true' : undefined}
                aria-describedby={
                  errors.taxRegistrationNumber ? `${baseId}-tax-num-err` : undefined
                }
                {...register('taxRegistrationNumber')}
              />
              <FieldError
                id={`${baseId}-tax-num-err`}
                message={errors.taxRegistrationNumber?.message}
              />
            </div>
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Brand Identity & Registered Address</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <fieldset disabled={readOnly} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-display`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Display Name
              </label>
              <Input
                id={`${baseId}-display`}
                autoComplete="organization"
                placeholder="Receipt & Portal Display Name"
                {...register('displayName')}
              />
              <FieldError id={`${baseId}-display-err`} message={errors.displayName?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-cemail`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Contact Email
              </label>
              <Input
                id={`${baseId}-cemail`}
                type="email"
                autoComplete="email"
                {...register('contactEmail')}
              />
              <FieldError id={`${baseId}-cemail-err`} message={errors.contactEmail?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-cphone`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Contact Phone
              </label>
              <Input
                id={`${baseId}-cphone`}
                type="tel"
                autoComplete="tel"
                {...register('contactPhone')}
              />
              <FieldError id={`${baseId}-cphone-err`} message={errors.contactPhone?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-web`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Website
              </label>
              <Input
                id={`${baseId}-web`}
                type="url"
                autoComplete="url"
                placeholder="https://spicegarden.in"
                {...register('website')}
              />
              <FieldError id={`${baseId}-web-err`} message={errors.website?.message} />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={`${baseId}-logo`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Brand Logo URL
              </label>
              <Input id={`${baseId}-logo`} placeholder="https://..." {...register('logo')} />
              <FieldError id={`${baseId}-logo-err`} message={errors.logo?.message} />
            </div>
          </fieldset>

          <AddressFieldsSection
            register={register}
            errors={errors}
            streetField="registeredAddress"
            streetLabel="Registered Street Address"
            cityField="city"
            stateField="state"
            countryField="country"
            postalCodeField="postalCode"
            disabled={readOnly}
          />

          <fieldset disabled={readOnly}>
            <label
              htmlFor={`${baseId}-prefs`}
              className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
            >
              Custom Preferences (JSON Object)
            </label>
            <textarea
              id={`${baseId}-prefs`}
              rows={4}
              placeholder='{"fiscalYearStartMonth": 4, "allowMultiCurrencyDisplay": false}'
              aria-invalid={errors.preferencesJson ? 'true' : undefined}
              aria-describedby={errors.preferencesJson ? `${baseId}-prefs-err` : undefined}
              className={cn(
                'flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 font-mono text-xs text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
              )}
              {...register('preferencesJson')}
            />
            <FieldError id={`${baseId}-prefs-err`} message={errors.preferencesJson?.message} />
          </fieldset>
        </CardContent>
      </Card>

      {canManageSettings ? (
        <div className="flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!isDirty || mutation.isPending}
            onClick={() => {
              if (settingsQuery.data) reset(settingsToFormValues(settingsQuery.data));
            }}
          >
            Reset Changes
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving Settings...' : 'Save Business Settings'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
