import { AddressFieldsSection } from '@/components/shared/AddressFieldsSection.js';
import { FieldError } from '@/components/shared/FieldError.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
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
import { businessesApi } from '@/features/businesses/api/businesses.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { idbCache } from '@/lib/idb-cache.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { Outlet } from '@/types/outlet.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { outletsApi } from '../api/outlets.api.js';
import {
  buildOutletFormSchema,
  OUTLET_FORM_DEFAULTS,
  type OutletFormValues,
  toCreateOutletPayload,
  toUpdateOutletPayload,
} from '../schemas/outlet.schema.js';

const OUTLET_FIELDS: readonly (keyof OutletFormValues)[] = [
  'businessId',
  'outletName',
  'outletCode',
  'outletType',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'country',
  'postalCode',
  'gstin',
  'openingTime',
  'closingTime',
  'timezone',
];

export interface OutletFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  outlet?: Outlet | null;
  lockedBusinessId?: string;
  onSuccess?: (outlet: Outlet) => void;
}

function toFormValues(outlet: Outlet): OutletFormValues {
  return {
    businessId: outlet.businessId,
    outletName: outlet.outletName,
    outletCode: outlet.outletCode,
    outletType: outlet.outletType ?? '',
    email: outlet.email ?? '',
    phone: outlet.phone ?? '',
    address: outlet.address ?? '',
    city: outlet.city ?? '',
    state: outlet.state ?? '',
    country: outlet.country ?? '',
    postalCode: outlet.postalCode ?? '',
    gstin: outlet.gstin ?? '',
    openingTime: outlet.openingTime ?? '',
    closingTime: outlet.closingTime ?? '',
    timezone: outlet.timezone ?? '',
  };
}

export function OutletFormDrawer({
  open,
  onOpenChange,
  outlet,
  lockedBusinessId,
  onSuccess,
}: OutletFormDrawerProps) {
  const isEdit = Boolean(outlet);
  const queryClient = useQueryClient();
  const baseId = useId();
  const user = useAuthStore((s) => s.user);
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const canViewBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_VIEW);

  const [serverError, setServerError] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);

  const draftKey = `draft:outlet:create:${lockedBusinessId ?? 'global'}`;
  const schema = useMemo(() => buildOutletFormSchema(isEdit), [isEdit]);

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'outlet-form', limit: 50 }),
    queryFn: () => businessesApi.list({ limit: 50 }),
    enabled: open && !isEdit && !lockedBusinessId && canViewBusinesses,
    staleTime: 60_000,
  });

  const businessOptions = useMemo(() => {
    if (businessesQuery.data?.items) {
      return businessesQuery.data.items.map((b) => ({
        id: b.id,
        label: `${b.businessName} (${b.businessCode})`,
      }));
    }
    return (user?.businesses ?? [])
      .filter((b) => b.isActive)
      .map((b) => ({
        id: b.businessId,
        label: `Business ${b.businessId.slice(0, 8)}`,
      }));
  }, [businessesQuery.data, user]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isDirty },
  } = useForm<OutletFormValues>({
    resolver: zodResolver(schema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      ...OUTLET_FORM_DEFAULTS,
      businessId: lockedBusinessId ?? selectedBusinessId ?? '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);

    if (outlet) {
      setRestoredDraft(false);
      reset(toFormValues(outlet));
      return;
    }

    const defaultBizId = lockedBusinessId ?? selectedBusinessId ?? businessOptions[0]?.id ?? '';
    let cancelled = false;
    void idbCache.getDraft<OutletFormValues>(draftKey).then((draft) => {
      if (cancelled) return;
      if (draft?.value) {
        reset({
          ...OUTLET_FORM_DEFAULTS,
          ...draft.value,
          businessId: lockedBusinessId ?? (draft.value.businessId || defaultBizId),
        });
        setRestoredDraft(true);
      } else {
        reset({
          ...OUTLET_FORM_DEFAULTS,
          businessId: defaultBizId,
        });
        setRestoredDraft(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, outlet, lockedBusinessId, selectedBusinessId, businessOptions, draftKey, reset]);

  useEffect(() => {
    if (!open || isEdit) return;
    let timeout: number | undefined;
    const subscription = watch((values) => {
      if (!isDirty) return;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        void idbCache.saveDraft(draftKey, values);
      }, 300);
    });
    return () => {
      window.clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [open, isEdit, isDirty, draftKey, watch]);

  const mutation = useMutation({
    mutationFn: async (values: OutletFormValues) => {
      if (outlet) {
        return outletsApi.update(outlet.id, toUpdateOutletPayload(values));
      }
      const targetBusinessId = lockedBusinessId ?? values.businessId;
      return outletsApi.create(targetBusinessId, toCreateOutletPayload(values));
    },
    onSuccess: async (saved) => {
      if (!isEdit) {
        await idbCache.clearDraft(draftKey);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(
        isEdit ? `Updated outlet ${saved.outletName}` : `Created outlet ${saved.outletName}`,
      );
      onOpenChange(false);
      onSuccess?.(saved);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      setServerError(applyServerFieldErrors(apiErr, setError, OUTLET_FIELDS));
    },
  });

  const handleDiscardDraft = async () => {
    await idbCache.clearDraft(draftKey);
    reset({
      ...OUTLET_FORM_DEFAULTS,
      businessId: lockedBusinessId ?? selectedBusinessId ?? businessOptions[0]?.id ?? '',
    });
    setRestoredDraft(false);
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? `Edit ${outlet?.outletName ?? 'Outlet'}` : 'Create Outlet'}
      description={
        isEdit
          ? 'Update branch details, GSTIN, service hours, and branch address.'
          : 'Add a restaurant branch, cloud kitchen, or counter under a business.'
      }
      isBusy={mutation.isPending}
    >
      <form
        noValidate
        onSubmit={handleSubmit((values) => {
          setServerError(null);
          mutation.mutate(values);
        })}
        className="space-y-6"
      >
        {restoredDraft && !isEdit ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--status-info)]/30 bg-[var(--status-info-bg)] px-3.5 py-2.5 text-xs text-[var(--status-info)]">
            <div className="flex items-center gap-2 font-medium">
              <Badge variant="info">Draft restored</Badge>
              <span>Your unsaved outlet form was restored from browser storage.</span>
            </div>
            <button
              type="button"
              onClick={() => void handleDiscardDraft()}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold underline hover:no-underline"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Discard draft
            </button>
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

        {!isEdit && !lockedBusinessId ? (
          <fieldset disabled={mutation.isPending}>
            <label
              htmlFor={`${baseId}-biz`}
              className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
            >
              Parent Business <span className="text-[var(--brand-primary)]">*</span>
            </label>
            <Controller
              control={control}
              name="businessId"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={mutation.isPending}
                >
                  <SelectTrigger
                    id={`${baseId}-biz`}
                    aria-invalid={errors.businessId ? 'true' : undefined}
                  >
                    <SelectValue placeholder="Select a business..." />
                  </SelectTrigger>
                  <SelectContent>
                    {businessOptions.map((biz) => (
                      <SelectItem key={biz.id} value={biz.id}>
                        {biz.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <FieldError id={`${baseId}-biz-err`} message={errors.businessId?.message} />
          </fieldset>
        ) : null}

        <fieldset disabled={mutation.isPending} className="space-y-4">
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            Outlet Profile & Tax
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Outlet Name <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-name`}
                autoFocus
                required
                placeholder="e.g. Indiranagar Flagship"
                aria-invalid={errors.outletName ? 'true' : undefined}
                aria-describedby={errors.outletName ? `${baseId}-name-err` : undefined}
                {...register('outletName')}
              />
              <FieldError id={`${baseId}-name-err`} message={errors.outletName?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-code`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Outlet Code <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-code`}
                required
                placeholder="e.g. BLR_IND_01"
                className="uppercase"
                aria-invalid={errors.outletCode ? 'true' : undefined}
                aria-describedby={errors.outletCode ? `${baseId}-code-err` : undefined}
                {...register('outletCode', {
                  onChange: (event) => {
                    event.target.value = String(event.target.value).toUpperCase();
                  },
                })}
              />
              <FieldError id={`${baseId}-code-err`} message={errors.outletCode?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-type`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Outlet Type
              </label>
              <Input
                id={`${baseId}-type`}
                placeholder="DINE_IN, CLOUD_KITCHEN, KIOSK, QSR"
                aria-invalid={errors.outletType ? 'true' : undefined}
                aria-describedby={errors.outletType ? `${baseId}-type-err` : undefined}
                {...register('outletType')}
              />
              <FieldError id={`${baseId}-type-err`} message={errors.outletType?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-gstin`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Branch GSTIN
              </label>
              <Input
                id={`${baseId}-gstin`}
                placeholder="e.g. 29AABCS1429B1ZS"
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
          </div>
        </fieldset>

        <fieldset disabled={mutation.isPending} className="space-y-4">
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            Operating Hours & Contact
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
                Timezone (IANA)
              </label>
              <Input
                id={`${baseId}-tz`}
                list={`${baseId}-tz-list`}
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
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-email`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Branch Email
              </label>
              <Input
                id={`${baseId}-email`}
                type="email"
                autoComplete="email"
                placeholder="indiranagar@spicegarden.in"
                aria-invalid={errors.email ? 'true' : undefined}
                aria-describedby={errors.email ? `${baseId}-email-err` : undefined}
                {...register('email')}
              />
              <FieldError id={`${baseId}-email-err`} message={errors.email?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-phone`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Branch Phone
              </label>
              <Input
                id={`${baseId}-phone`}
                type="tel"
                autoComplete="tel"
                placeholder="+91 80 4123 4567"
                aria-invalid={errors.phone ? 'true' : undefined}
                aria-describedby={errors.phone ? `${baseId}-phone-err` : undefined}
                {...register('phone')}
              />
              <FieldError id={`${baseId}-phone-err`} message={errors.phone?.message} />
            </div>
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
          disabled={mutation.isPending}
        />

        <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending
              ? isEdit
                ? 'Saving Outlet...'
                : 'Creating Outlet...'
              : isEdit
                ? 'Save Outlet Changes'
                : 'Create Outlet'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
