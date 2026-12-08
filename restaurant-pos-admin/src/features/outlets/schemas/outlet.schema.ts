import {
  GSTIN_REGEX,
  isValidIanaTimezone,
  normalizeOptionalString,
  parsePreferencesJson,
  TENANT_CODE_REGEX,
  TIME_HH_MM_REGEX,
} from '@/lib/form-utils.js';
import { z } from 'zod';
import type {
  CreateOutletPayload,
  UpdateOutletPayload,
  UpdateOutletSettingsPayload,
} from '../api/outlets.api.js';

const optionalTrimmedMax = (max: number, label: string) =>
  z.string().trim().max(max, `${label} cannot exceed ${max} characters`);

const optionalEmailSchema = z
  .string()
  .trim()
  .max(255, 'Email cannot exceed 255 characters')
  .refine((val) => val === '' || z.string().email().safeParse(val).success, {
    message: 'Enter a valid email address',
  });

const optionalGstinSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || GSTIN_REGEX.test(val.toUpperCase()), {
    message: 'GSTIN must be 5–32 uppercase letters, digits, or hyphens',
  });

const optionalTimeSchema = z
  .string()
  .trim()
  .refine((val) => val === '' || TIME_HH_MM_REGEX.test(val), {
    message: 'Time must use HH:MM 24-hour format (e.g. 09:00)',
  });

const optionalTimezoneSchema = z
  .string()
  .trim()
  .max(64, 'Timezone cannot exceed 64 characters')
  .refine((val) => val === '' || isValidIanaTimezone(val), {
    message: 'Enter a valid IANA timezone (e.g. Asia/Kolkata)',
  });

export const baseOutletFormSchema = z.object({
  businessId: z.string().trim(),
  outletName: z
    .string()
    .trim()
    .min(2, 'Outlet name must be at least 2 characters')
    .max(150, 'Outlet name cannot exceed 150 characters'),
  outletCode: z
    .string()
    .trim()
    .min(2, 'Outlet code must be at least 2 characters')
    .max(64, 'Outlet code cannot exceed 64 characters')
    .regex(
      TENANT_CODE_REGEX,
      'Use uppercase letters, digits, hyphens, or underscores starting with an alphanumeric character',
    ),
  outletType: optionalTrimmedMax(64, 'Outlet type'),
  email: optionalEmailSchema,
  phone: optionalTrimmedMax(30, 'Phone'),
  address: optionalTrimmedMax(300, 'Address'),
  city: optionalTrimmedMax(100, 'City'),
  state: optionalTrimmedMax(100, 'State'),
  country: optionalTrimmedMax(100, 'Country'),
  postalCode: optionalTrimmedMax(30, 'Postal code'),
  gstin: optionalGstinSchema,
  openingTime: optionalTimeSchema,
  closingTime: optionalTimeSchema,
  timezone: optionalTimezoneSchema,
});

export function buildOutletFormSchema(isEdit: boolean) {
  return baseOutletFormSchema.refine(
    (values) => isEdit || z.string().uuid().safeParse(values.businessId).success,
    {
      path: ['businessId'],
      message: 'Select a parent business',
    },
  );
}

export type OutletFormValues = z.infer<typeof baseOutletFormSchema>;

export const OUTLET_FORM_DEFAULTS: OutletFormValues = {
  businessId: '',
  outletName: '',
  outletCode: '',
  outletType: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  gstin: '',
  openingTime: '',
  closingTime: '',
  timezone: 'Asia/Kolkata',
};

export function toCreateOutletPayload(values: OutletFormValues): CreateOutletPayload {
  const gstinNormalized = normalizeOptionalString(values.gstin, 'create')?.toUpperCase();
  return {
    outletName: values.outletName.trim(),
    outletCode: values.outletCode.trim().toUpperCase(),
    outletType: normalizeOptionalString(values.outletType, 'create') ?? undefined,
    email: normalizeOptionalString(values.email, 'create') ?? undefined,
    phone: normalizeOptionalString(values.phone, 'create') ?? undefined,
    address: normalizeOptionalString(values.address, 'create') ?? undefined,
    city: normalizeOptionalString(values.city, 'create') ?? undefined,
    state: normalizeOptionalString(values.state, 'create') ?? undefined,
    country: normalizeOptionalString(values.country, 'create') ?? undefined,
    postalCode: normalizeOptionalString(values.postalCode, 'create') ?? undefined,
    gstin: gstinNormalized,
    openingTime: normalizeOptionalString(values.openingTime, 'create') ?? undefined,
    closingTime: normalizeOptionalString(values.closingTime, 'create') ?? undefined,
    timezone: normalizeOptionalString(values.timezone, 'create') ?? undefined,
  };
}

export function toUpdateOutletPayload(values: OutletFormValues): UpdateOutletPayload {
  const gstinRaw = normalizeOptionalString(values.gstin, 'update');
  return {
    outletName: values.outletName.trim(),
    outletCode: values.outletCode.trim().toUpperCase(),
    outletType: normalizeOptionalString(values.outletType, 'update'),
    email: normalizeOptionalString(values.email, 'update'),
    phone: normalizeOptionalString(values.phone, 'update'),
    address: normalizeOptionalString(values.address, 'update'),
    city: normalizeOptionalString(values.city, 'update'),
    state: normalizeOptionalString(values.state, 'update'),
    country: normalizeOptionalString(values.country, 'update'),
    postalCode: normalizeOptionalString(values.postalCode, 'update'),
    gstin: gstinRaw ? gstinRaw.toUpperCase() : null,
    openingTime: normalizeOptionalString(values.openingTime, 'update'),
    closingTime: normalizeOptionalString(values.closingTime, 'update'),
    timezone: normalizeOptionalString(values.timezone, 'update'),
  };
}

export const outletSettingsSchema = z.object({
  operationalStatus: z.enum(['OPEN', 'PAUSED', 'CLOSED']),
  openingTime: optionalTimeSchema,
  closingTime: optionalTimeSchema,
  timezone: z
    .string()
    .trim()
    .min(2, 'Timezone is required')
    .max(64, 'Timezone cannot exceed 64 characters')
    .refine(isValidIanaTimezone, 'Select or enter a valid IANA timezone (e.g. Asia/Kolkata)'),
  gstin: optionalGstinSchema,
  receiptFooter: optionalTrimmedMax(500, 'Receipt footer'),
  contactEmail: optionalEmailSchema,
  contactPhone: optionalTrimmedMax(30, 'Contact phone'),
  address: optionalTrimmedMax(300, 'Address'),
  city: optionalTrimmedMax(100, 'City'),
  state: optionalTrimmedMax(100, 'State'),
  country: optionalTrimmedMax(100, 'Country'),
  postalCode: optionalTrimmedMax(30, 'Postal code'),
  preferencesJson: z.string().refine((val) => {
    if (!val.trim()) return true;
    try {
      const parsed: unknown = JSON.parse(val);
      return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
    } catch {
      return false;
    }
  }, 'Preferences must be a valid JSON object (e.g. {"autoKotPrint": true})'),
});

export type OutletSettingsFormValues = z.infer<typeof outletSettingsSchema>;

export function toUpdateOutletSettingsPayload(
  values: OutletSettingsFormValues,
): UpdateOutletSettingsPayload {
  const gstinRaw = normalizeOptionalString(values.gstin, 'update');
  return {
    operationalStatus: values.operationalStatus,
    openingTime: normalizeOptionalString(values.openingTime, 'update'),
    closingTime: normalizeOptionalString(values.closingTime, 'update'),
    timezone: values.timezone.trim(),
    gstin: gstinRaw ? gstinRaw.toUpperCase() : null,
    receiptFooter: normalizeOptionalString(values.receiptFooter, 'update'),
    contactEmail: normalizeOptionalString(values.contactEmail, 'update'),
    contactPhone: normalizeOptionalString(values.contactPhone, 'update'),
    address: normalizeOptionalString(values.address, 'update'),
    city: normalizeOptionalString(values.city, 'update'),
    state: normalizeOptionalString(values.state, 'update'),
    country: normalizeOptionalString(values.country, 'update'),
    postalCode: normalizeOptionalString(values.postalCode, 'update'),
    preferences: parsePreferencesJson(values.preferencesJson, 'update'),
  };
}
