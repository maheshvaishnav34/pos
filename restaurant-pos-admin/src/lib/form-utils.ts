import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { AppApiError } from './api-error.js';

export const WEBSITE_REGEX = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;
export const TENANT_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{1,63}$/;
export const GSTIN_REGEX = /^[A-Z0-9-]{5,32}$/;
export const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const CURRENCY_CODE_REGEX = /^[A-Z]{3}$/;

export function isValidIanaTimezone(timezone: string): boolean {
  if (!timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Strips empty strings and undefined/null entries from query filter objects
 * so NestJS ValidationPipe never sees `?search=` or `?status=`.
 */
export function cleanQueryParams<T extends object>(params: T): Partial<T> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    cleaned[key] = typeof value === 'string' ? value.trim() : value;
  }
  return cleaned as Partial<T>;
}

/**
 * Converts optional trimmed string inputs into `undefined` (for POST create)
 * or `null` (for PATCH updates when clearing an existing value).
 */
export function normalizeOptionalString(
  value: string | null | undefined,
  mode: 'create' | 'update',
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return mode === 'update' ? null : undefined;
  const trimmed = value.trim();
  if (!trimmed) {
    return mode === 'update' ? null : undefined;
  }
  return trimmed;
}

/**
 * Parses an optional JSON object string into a plain record for `preferences`.
 */
export function parsePreferencesJson(
  raw: string | undefined,
  mode: 'create' | 'update',
): Record<string, unknown> | null | undefined {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return mode === 'update' ? null : undefined;
  }
  const parsed: unknown = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Preferences must be a valid JSON object (e.g. {"autoPrint": true})');
  }
  return parsed as Record<string, unknown>;
}

/**
 * Maps backend `AppApiError` validation field errors onto React Hook Form fields
 * and returns any non-field message to show in the form error banner.
 */
export function applyServerFieldErrors<TFieldValues extends FieldValues>(
  error: AppApiError,
  setError: UseFormSetError<TFieldValues>,
  allowedFields: readonly (Path<TFieldValues> & string)[],
): string {
  const fieldErrors = error.getFieldErrors();
  const allowed = new Set<string>(allowedFields);
  for (const [field, message] of Object.entries(fieldErrors)) {
    if (allowed.has(field)) {
      setError(field as Path<TFieldValues>, { type: 'server', message });
    }
  }
  return error.message;
}
