import { AddressFieldsSection } from '@/components/shared/AddressFieldsSection.js';
import { FieldError } from '@/components/shared/FieldError.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { applyServerFieldErrors } from '@/lib/form-utils.js';
import { idbCache } from '@/lib/idb-cache.js';
import { queryKeys } from '@/lib/query-keys.js';
import type { Business } from '@/types/business.types.js';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { businessesApi } from '../api/businesses.api.js';
import {
  BUSINESS_FORM_DEFAULTS,
  businessFormSchema,
  type BusinessFormValues,
  toCreateBusinessPayload,
  toUpdateBusinessPayload,
} from '../schemas/business.schema.js';

const BUSINESS_DRAFT_KEY = 'draft:business:create';
const BUSINESS_FIELDS: readonly (keyof BusinessFormValues)[] = [
  'businessName',
  'legalName',
  'businessCode',
  'businessType',
  'email',
  'phone',
  'website',
  'logo',
  'address',
  'city',
  'state',
  'country',
  'postalCode',
  'taxRegistrationNumber',
];

export interface BusinessFormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  business?: Business | null;
  onSuccess?: (business: Business) => void;
}

function toFormValues(business: Business): BusinessFormValues {
  return {
    businessName: business.businessName,
    legalName: business.legalName ?? '',
    businessCode: business.businessCode,
    businessType: business.businessType ?? '',
    email: business.email ?? '',
    phone: business.phone ?? '',
    website: business.website ?? '',
    logo: business.logo ?? '',
    address: business.address ?? '',
    city: business.city ?? '',
    state: business.state ?? '',
    country: business.country ?? '',
    postalCode: business.postalCode ?? '',
    taxRegistrationNumber: business.taxRegistrationNumber ?? '',
  };
}

export function BusinessFormDrawer({
  open,
  onOpenChange,
  business,
  onSuccess,
}: BusinessFormDrawerProps) {
  const isEdit = Boolean(business);
  const queryClient = useQueryClient();
  const baseId = useId();
  const [serverError, setServerError] = useState<string | null>(null);
  const [restoredDraft, setRestoredDraft] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setError,
    formState: { errors, isDirty },
  } = useForm<BusinessFormValues>({
    resolver: zodResolver(businessFormSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: BUSINESS_FORM_DEFAULTS,
  });

  useEffect(() => {
    if (!open) return;
    setServerError(null);

    if (business) {
      setRestoredDraft(false);
      reset(toFormValues(business));
      return;
    }

    let cancelled = false;
    void idbCache.getDraft<BusinessFormValues>(BUSINESS_DRAFT_KEY).then((draft) => {
      if (cancelled) return;
      if (draft?.value) {
        reset({ ...BUSINESS_FORM_DEFAULTS, ...draft.value });
        setRestoredDraft(true);
      } else {
        reset(BUSINESS_FORM_DEFAULTS);
        setRestoredDraft(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, business, reset]);

  useEffect(() => {
    if (!open || isEdit) return;
    let timeout: number | undefined;
    const subscription = watch((values) => {
      if (!isDirty) return;
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => {
        void idbCache.saveDraft(BUSINESS_DRAFT_KEY, values);
      }, 300);
    });
    return () => {
      window.clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, [open, isEdit, isDirty, watch]);

  const mutation = useMutation({
    mutationFn: async (values: BusinessFormValues) => {
      if (business) {
        return businessesApi.update(business.id, toUpdateBusinessPayload(values));
      }
      return businessesApi.create(toCreateBusinessPayload(values));
    },
    onSuccess: async (saved) => {
      if (!isEdit) {
        await idbCache.clearDraft(BUSINESS_DRAFT_KEY);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(
        isEdit
          ? `Updated business ${saved.businessName}`
          : `Created business ${saved.businessName}`,
      );
      onOpenChange(false);
      onSuccess?.(saved);
    },
    onError: (err) => {
      const apiErr = parseApiError(err);
      const message = applyServerFieldErrors(apiErr, setError, BUSINESS_FIELDS);
      setServerError(message);
    },
  });

  const handleDiscardDraft = async () => {
    await idbCache.clearDraft(BUSINESS_DRAFT_KEY);
    reset(BUSINESS_FORM_DEFAULTS);
    setRestoredDraft(false);
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? `Edit ${business?.businessName ?? 'Business'}` : 'Create Business'}
      description={
        isEdit
          ? 'Update brand identity, tax registration, and registered contact details.'
          : 'Onboard a new restaurant brand with a unique business code and tax profile.'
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
              <span>Your unsaved business details were recovered from browser storage.</span>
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

        <fieldset disabled={mutation.isPending} className="space-y-4">
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            Brand & Registration
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Business Name <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-name`}
                autoFocus
                required
                autoComplete="organization"
                placeholder="e.g. Spice Garden Kitchen"
                aria-invalid={errors.businessName ? 'true' : undefined}
                aria-describedby={errors.businessName ? `${baseId}-name-err` : undefined}
                {...register('businessName')}
              />
              <FieldError id={`${baseId}-name-err`} message={errors.businessName?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-code`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Business Code <span className="text-[var(--brand-primary)]">*</span>
              </label>
              <Input
                id={`${baseId}-code`}
                required
                placeholder="e.g. SPICE_GARDEN"
                className="uppercase"
                aria-invalid={errors.businessCode ? 'true' : undefined}
                aria-describedby={errors.businessCode ? `${baseId}-code-err` : undefined}
                {...register('businessCode', {
                  onChange: (event) => {
                    event.target.value = String(event.target.value).toUpperCase();
                  },
                })}
              />
              <FieldError id={`${baseId}-code-err`} message={errors.businessCode?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-legal`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Legal Entity Name
              </label>
              <Input
                id={`${baseId}-legal`}
                placeholder="e.g. Spice Garden Hospitality Pvt Ltd"
                aria-invalid={errors.legalName ? 'true' : undefined}
                aria-describedby={errors.legalName ? `${baseId}-legal-err` : undefined}
                {...register('legalName')}
              />
              <FieldError id={`${baseId}-legal-err`} message={errors.legalName?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-type`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Business Type
              </label>
              <Input
                id={`${baseId}-type`}
                placeholder="RESTAURANT, QSR, CAFE, BAKERY"
                aria-invalid={errors.businessType ? 'true' : undefined}
                aria-describedby={errors.businessType ? `${baseId}-type-err` : undefined}
                {...register('businessType')}
              />
              <FieldError id={`${baseId}-type-err`} message={errors.businessType?.message} />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor={`${baseId}-tax`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Tax Registration Number (GSTIN / VAT / TRN)
              </label>
              <Input
                id={`${baseId}-tax`}
                placeholder="e.g. 29AABCS1429B1ZS"
                aria-invalid={errors.taxRegistrationNumber ? 'true' : undefined}
                aria-describedby={errors.taxRegistrationNumber ? `${baseId}-tax-err` : undefined}
                {...register('taxRegistrationNumber')}
              />
              <FieldError
                id={`${baseId}-tax-err`}
                message={errors.taxRegistrationNumber?.message}
              />
            </div>
          </div>
        </fieldset>

        <fieldset disabled={mutation.isPending} className="space-y-4">
          <legend className="text-sm font-semibold text-[var(--ink-primary)]">
            Contact & Brand Links
          </legend>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${baseId}-email`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Official Email
              </label>
              <Input
                id={`${baseId}-email`}
                type="email"
                autoComplete="email"
                placeholder="ops@spicegarden.in"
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
                Phone Number
              </label>
              <Input
                id={`${baseId}-phone`}
                type="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                aria-invalid={errors.phone ? 'true' : undefined}
                aria-describedby={errors.phone ? `${baseId}-phone-err` : undefined}
                {...register('phone')}
              />
              <FieldError id={`${baseId}-phone-err`} message={errors.phone?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-website`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Website
              </label>
              <Input
                id={`${baseId}-website`}
                type="url"
                autoComplete="url"
                placeholder="https://spicegarden.in"
                aria-invalid={errors.website ? 'true' : undefined}
                aria-describedby={errors.website ? `${baseId}-website-err` : undefined}
                {...register('website')}
              />
              <FieldError id={`${baseId}-website-err`} message={errors.website?.message} />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-logo`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Logo URL / Path
              </label>
              <Input
                id={`${baseId}-logo`}
                placeholder="https://cdn.example.com/logo.png"
                aria-invalid={errors.logo ? 'true' : undefined}
                aria-describedby={errors.logo ? `${baseId}-logo-err` : undefined}
                {...register('logo')}
              />
              <FieldError id={`${baseId}-logo-err`} message={errors.logo?.message} />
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
                ? 'Saving Business...'
                : 'Creating Business...'
              : isEdit
                ? 'Save Business Changes'
                : 'Create Business'}
          </Button>
        </div>
      </form>
    </SideDrawer>
  );
}
