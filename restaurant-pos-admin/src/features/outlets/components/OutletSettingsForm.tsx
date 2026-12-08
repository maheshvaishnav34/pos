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
import { COMMON_TIMEZONES } from '@/config/constants.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { cn } from '@/lib/cn.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { OutletSettings } from '@/types/outlet.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, AlertTriangle, Lock } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { outletsApi } from '../api/outlets.api.js';
import {
  outletSettingsSchema,
  type OutletSettingsFormValues,
  toUpdateOutletSettingsPayload,
} from '../schemas/outlet.schema.js';

const OUTLET_SETTINGS_FIELDS: readonly (keyof OutletSettingsFormValues)[] = [
  'operationalStatus',
  'openingTime',
  'closingTime',
  'timezone',
  'gstin',
  'receiptFooter',
  'contactEmail',
  'contactPhone',
  'address',
  'city',
  'state',
  'country',
  'postalCode',
];

function settingsToFormValues(settings: OutletSettings): OutletSettingsFormValues {
  return {
    operationalStatus: settings.operationalStatus,
    openingTime: settings.openingTime ?? '',
    closingTime: settings.closingTime ?? '',
    timezone: settings.timezone || 'Asia/Kolkata',
    gstin: settings.gstin ?? '',
    receiptFooter: settings.receiptFooter ?? '',
    contactEmail: settings.contactEmail ?? '',
    contactPhone: settings.contactPhone ?? '',
    address: settings.address ?? '',
    city: settings.city ?? '',
    state: settings.state ?? '',
    country: settings.country ?? '',
    postalCode: settings.postalCode ?? '',
    preferencesJson: settings.preferences ? JSON.stringify(settings.preferences, null, 2) : '',
  };
}

export interface OutletSettingsFormProps {
  outletId: string;
}

export function OutletSettingsForm({ outletId }: OutletSettingsFormProps) {
  const user = useAuthStore((s) => s.user);
  const canManageSettings = hasPermission(user, PERMISSIONS.SETTINGS_MANAGE);
  const queryClient = useQueryClient();
  const baseId = useId();
  const [serverError, setServerError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: queryKeys.outlets.settings(outletId),
    queryFn: () => outletsApi.getSettings(outletId),
  });

  const {
    register,
    control,
    watch,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<OutletSettingsFormValues>({
    resolver: zodResolver(outletSettingsSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      operationalStatus: 'OPEN',
      openingTime: '',
      closingTime: '',
      timezone: 'Asia/Kolkata',
      gstin: '',
      receiptFooter: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      preferencesJson: '',
    },
  });

  useEffect(() => {
    if (settingsQuery.data) {
      reset(settingsToFormValues(settingsQuery.data));
    }
  }, [settingsQuery.data, reset]);

  const mutation = useMutation({
    mutationFn: (values: OutletSettingsFormValues) =>
      outletsApi.updateSettings(outletId, toUpdateOutletSettingsPayload(values)),
    onSuccess: async (updated) => {
      reset(settingsToFormValues(updated));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.settings(outletId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.detail(outletId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success('Outlet settings updated');
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(applyServerFieldErrors(apiErr, setError, OUTLET_SETTINGS_FIELDS));
    },
  });

  const operationalStatus = watch('operationalStatus');
  const receiptFooter = watch('receiptFooter');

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
            You have view-only access. <code>settings.manage</code> permission is required to modify
            outlet settings.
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
          <CardTitle>Operational State & Service Hours</CardTitle>
          <CardDescription>
            Control whether this outlet is actively accepting service and manage kitchen/POS hours.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {operationalStatus !== 'OPEN' ? (
            <div className="flex items-center gap-2 rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] px-3.5 py-2.5 text-sm text-[var(--status-warning)]">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {operationalStatus === 'PAUSED'
                  ? 'Outlet is currently PAUSED. Ordering channels may temporarily halt orders.'
                  : 'Outlet is currently CLOSED operationally.'}
              </span>
            </div>
          ) : null}

          <fieldset
            disabled={readOnly}
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div>
              <label
                htmlFor={`${baseId}-opstatus`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Operational Status
              </label>
              <Controller
                control={control}
                name="operationalStatus"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={readOnly}>
                    <SelectTrigger id={`${baseId}-opstatus`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="OPEN">OPEN</SelectItem>
                      <SelectItem value="PAUSED">PAUSED</SelectItem>
                      <SelectItem value="CLOSED">CLOSED</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-open`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Opening Time (HH:MM)
              </label>
              <Input
                id={`${baseId}-open`}
                inputMode="numeric"
                placeholder="09:00"
                aria-invalid={errors.openingTime ? 'true' : undefined}
                aria-describedby={errors.openingTime ? `${baseId}-open-err` : undefined}
                {...register('openingTime')}
              />
              <FieldError id={`${baseId}-open-err`} message={errors.openingTime?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-close`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Closing Time (HH:MM)
              </label>
              <Input
                id={`${baseId}-close`}
                inputMode="numeric"
                placeholder="23:30"
                aria-invalid={errors.closingTime ? 'true' : undefined}
                aria-describedby={errors.closingTime ? `${baseId}-close-err` : undefined}
                {...register('closingTime')}
              />
              <FieldError id={`${baseId}-close-err`} message={errors.closingTime?.message} />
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
          </fieldset>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tax, Receipt & Branch Address</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <fieldset disabled={readOnly} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${baseId}-gstin`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                GSTIN
              </label>
              <Input
                id={`${baseId}-gstin`}
                className="uppercase"
                aria-invalid={errors.gstin ? 'true' : undefined}
                aria-describedby={errors.gstin ? `${baseId}-gstin-err` : undefined}
                {...register('gstin', {
                  onChange: (event) => {
                    event.target.value = String(event.target.value).toUpperCase();
                  },
                })}
              />
              <FieldError id={`${baseId}-gstin-err`} message={errors.gstin?.message} />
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

            <div className="sm:col-span-3">
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor={`${baseId}-footer`}
                  className="block text-sm font-medium text-[var(--ink-primary)]"
                >
                  Receipt Footer Note
                </label>
                <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {receiptFooter.length}/500
                </span>
              </div>
              <textarea
                id={`${baseId}-footer`}
                rows={3}
                placeholder="Thank you for dining with us! Visit again."
                aria-invalid={errors.receiptFooter ? 'true' : undefined}
                aria-describedby={errors.receiptFooter ? `${baseId}-footer-err` : undefined}
                className={cn(
                  'flex w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-sm text-[var(--ink-primary)] shadow-2xs transition-colors placeholder:text-[var(--ink-muted)] disabled:cursor-not-allowed disabled:opacity-50',
                )}
                {...register('receiptFooter')}
              />
              <FieldError id={`${baseId}-footer-err`} message={errors.receiptFooter?.message} />
            </div>
          </fieldset>

          <AddressFieldsSection
            register={register}
            errors={errors}
            streetField="address"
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
              placeholder='{"autoPrintKot": true, "kotCopies": 2}'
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
            {mutation.isPending ? 'Saving Settings...' : 'Save Outlet Settings'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
