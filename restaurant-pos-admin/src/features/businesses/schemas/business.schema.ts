import {
  CURRENCY_CODE_REGEX,
  isValidIanaTimezone,
  normalizeOptionalString,
  parsePreferencesJson,
  TENANT_CODE_REGEX,
  WEBSITE_REGEX,
} from '@/lib/form-utils.js';
import { z } from 'zod';
import type {
  CreateBusinessPayload,
  UpdateBusinessPayload,
  UpdateBusinessSettingsPayload,
} from '../api/businesses.api.js';

const optionalTrimmedMax = (max: number, label: string) =>
  z.string().trim().max(max, `${label} cannot exceed ${max} characters`);

const optionalWebsiteSchema = z
  .string()
  .trim()
  .max(255, 'Website URL cannot exceed 255 characters')
  .refine((val) => val === '' || WEBSITE_REGEX.test(val), {
    message: 'Enter a valid http:// or https:// website URL',
  });

const optionalEmailSchema = z
  .string()
  .trim()
  .max(255, 'Email cannot exceed 255 characters')
  .refine((val) => val === '' || z.string().email().safeParse(val).success, {
    message: 'Enter a valid email address',
  });

export const businessFormSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, 'Business name must be at least 2 characters')
    .max(150, 'Business name cannot exceed 150 characters'),
  legalName: optionalTrimmedMax(200, 'Legal name'),
  businessCode: z
    .string()
    .trim()
    .min(2, 'Business code must be at least 2 characters')
    .max(64, 'Business code cannot exceed 64 characters')
    .regex(
      TENANT_CODE_REGEX,
      'Use uppercase letters, digits, hyphens, or underscores starting with an alphanumeric character',
    ),
  businessType: optionalTrimmedMax(64, 'Business type'),
  email: optionalEmailSchema,
  phone: optionalTrimmedMax(30, 'Phone'),
  website: optionalWebsiteSchema,
  logo: optionalTrimmedMax(500, 'Logo URL'),
  address: optionalTrimmedMax(300, 'Address'),
  city: optionalTrimmedMax(100, 'City'),
  state: optionalTrimmedMax(100, 'State'),
  country: optionalTrimmedMax(100, 'Country'),
  postalCode: optionalTrimmedMax(30, 'Postal code'),
  taxRegistrationNumber: optionalTrimmedMax(100, 'Tax registration number'),
});

export type BusinessFormValues = z.infer<typeof businessFormSchema>;

export const BUSINESS_FORM_DEFAULTS: BusinessFormValues = {
  businessName: '',
  legalName: '',
  businessCode: '',
  businessType: '',
  email: '',
  phone: '',
  website: '',
  logo: '',
  address: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  taxRegistrationNumber: '',
};

export function toCreateBusinessPayload(values: BusinessFormValues): CreateBusinessPayload {
  return {
    businessName: values.businessName.trim(),
    businessCode: values.businessCode.trim().toUpperCase(),
    legalName: normalizeOptionalString(values.legalName, 'create') ?? undefined,
    businessType: normalizeOptionalString(values.businessType, 'create') ?? undefined,
    email: normalizeOptionalString(values.email, 'create') ?? undefined,
    phone: normalizeOptionalString(values.phone, 'create') ?? undefined,
    website: normalizeOptionalString(values.website, 'create') ?? undefined,
    logo: normalizeOptionalString(values.logo, 'create') ?? undefined,
    address: normalizeOptionalString(values.address, 'create') ?? undefined,
    city: normalizeOptionalString(values.city, 'create') ?? undefined,
    state: normalizeOptionalString(values.state, 'create') ?? undefined,
    country: normalizeOptionalString(values.country, 'create') ?? undefined,
    postalCode: normalizeOptionalString(values.postalCode, 'create') ?? undefined,
    taxRegistrationNumber:
      normalizeOptionalString(values.taxRegistrationNumber, 'create') ?? undefined,
  };
}

export function toUpdateBusinessPayload(values: BusinessFormValues): UpdateBusinessPayload {
  return {
    businessName: values.businessName.trim(),
    businessCode: values.businessCode.trim().toUpperCase(),
    legalName: normalizeOptionalString(values.legalName, 'update'),
    businessType: normalizeOptionalString(values.businessType, 'update'),
    email: normalizeOptionalString(values.email, 'update'),
    phone: normalizeOptionalString(values.phone, 'update'),
    website: normalizeOptionalString(values.website, 'update'),
    logo: normalizeOptionalString(values.logo, 'update'),
    address: normalizeOptionalString(values.address, 'update'),
    city: normalizeOptionalString(values.city, 'update'),
    state: normalizeOptionalString(values.state, 'update'),
    country: normalizeOptionalString(values.country, 'update'),
    postalCode: normalizeOptionalString(values.postalCode, 'update'),
    taxRegistrationNumber: normalizeOptionalString(values.taxRegistrationNumber, 'update'),
  };
}

export const businessSettingsSchema = z.object({
  displayName: optionalTrimmedMax(150, 'Display name'),
  logo: optionalTrimmedMax(500, 'Logo URL'),
  contactEmail: optionalEmailSchema,
  contactPhone: optionalTrimmedMax(30, 'Contact phone'),
  website: optionalWebsiteSchema,
  registeredAddress: optionalTrimmedMax(300, 'Registered address'),
  city: optionalTrimmedMax(100, 'City'),
  state: optionalTrimmedMax(100, 'State'),
  country: optionalTrimmedMax(100, 'Country'),
  postalCode: optionalTrimmedMax(30, 'Postal code'),
  defaultCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CURRENCY_CODE_REGEX, 'Use a 3-letter ISO 4217 currency code (e.g. INR, USD)'),
  timezone: z
    .string()
    .trim()
    .min(2, 'Timezone is required')
    .max(64, 'Timezone cannot exceed 64 characters')
    .refine(isValidIanaTimezone, 'Select or enter a valid IANA timezone (e.g. Asia/Kolkata)'),
  taxRegistrationNumber: optionalTrimmedMax(100, 'Tax registration number'),
  taxRegistrationLabel: optionalTrimmedMax(50, 'Tax registration label'),
  preferencesJson: z.string().refine((val) => {
    if (!val.trim()) return true;
    try {
      const parsed: unknown = JSON.parse(val);
      return Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
    } catch {
      return false;
    }
  }, 'Preferences must be a valid JSON object (e.g. {"autoRoundOff": true})'),
});

export type BusinessSettingsFormValues = z.infer<typeof businessSettingsSchema>;

export function toUpdateBusinessSettingsPayload(
  values: BusinessSettingsFormValues,
): UpdateBusinessSettingsPayload {
  return {
    displayName: normalizeOptionalString(values.displayName, 'update'),
    logo: normalizeOptionalString(values.logo, 'update'),
    contactEmail: normalizeOptionalString(values.contactEmail, 'update'),
    contactPhone: normalizeOptionalString(values.contactPhone, 'update'),
    website: normalizeOptionalString(values.website, 'update'),
    registeredAddress: normalizeOptionalString(values.registeredAddress, 'update'),
    city: normalizeOptionalString(values.city, 'update'),
    state: normalizeOptionalString(values.state, 'update'),
    country: normalizeOptionalString(values.country, 'update'),
    postalCode: normalizeOptionalString(values.postalCode, 'update'),
    defaultCurrency: values.defaultCurrency.trim().toUpperCase(),
    timezone: values.timezone.trim(),
    taxRegistrationNumber: normalizeOptionalString(values.taxRegistrationNumber, 'update'),
    taxRegistrationLabel: normalizeOptionalString(values.taxRegistrationLabel, 'update'),
    preferences: parsePreferencesJson(values.preferencesJson, 'update'),
  };
}
