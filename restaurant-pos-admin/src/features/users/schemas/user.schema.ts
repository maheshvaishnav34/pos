import { normalizeOptionalString } from '@/lib/form-utils.js';
import type { Role } from '@/types/rbac.types.js';
import { z } from 'zod';
import type {
  CreateUserPayload,
  RoleAssignmentPayload,
  UpdateUserPayload,
} from '../api/users.api.js';

export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,64}$/;
export const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

const baseUserFields = {
  name: z
    .string()
    .trim()
    .min(2, 'Full name must be at least 2 characters')
    .max(120, 'Full name cannot exceed 120 characters'),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .max(255, 'Email cannot exceed 255 characters'),
  username: z
    .string()
    .trim()
    .regex(
      USERNAME_REGEX,
      'Username must be 3–64 characters using letters, numbers, dots, underscores, or hyphens',
    ),
  phone: z.string().trim().max(30, 'Phone number cannot exceed 30 characters'),
  businessIds: z.array(z.string().uuid()),
  outletIds: z.array(z.string().uuid()),
};

export const createUserSchema = z.object({
  ...baseUserFields,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password cannot exceed 128 characters')
    .regex(
      STRONG_PASSWORD_REGEX,
      'Password must include at least one uppercase letter, one lowercase letter, and one digit',
    ),
});

export const updateUserSchema = z.object(baseUserFields);

export type CreateUserFormValues = z.infer<typeof createUserSchema>;
export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;

export const CREATE_USER_DEFAULTS: CreateUserFormValues = {
  name: '',
  email: '',
  username: '',
  phone: '',
  password: '',
  businessIds: [],
  outletIds: [],
};

export interface ScopedRoleDraftRow {
  rowKey: string;
  roleId: string;
  businessId: string;
  outletId: string;
}

export function validateScopedRoleAssignments(
  rows: ScopedRoleDraftRow[],
  rolesById: Map<string, Role>,
): { valid: boolean; errors: Record<string, string>; payload: RoleAssignmentPayload[] } {
  const errors: Record<string, string> = {};
  const payload: RoleAssignmentPayload[] = [];
  const uuidCheck = z.string().uuid();

  for (const row of rows) {
    if (!uuidCheck.safeParse(row.roleId).success) {
      errors[row.rowKey] = 'Select a valid role or enter a valid role UUID.';
      continue;
    }

    const matchedRole = rolesById.get(row.roleId);
    if (matchedRole?.scope === 'BUSINESS') {
      if (!uuidCheck.safeParse(row.businessId).success) {
        errors[row.rowKey] = `${matchedRole.name} requires a Business assignment.`;
        continue;
      }
      payload.push({
        roleId: row.roleId,
        businessId: row.businessId,
      });
    } else if (matchedRole?.scope === 'OUTLET') {
      if (!uuidCheck.safeParse(row.outletId).success) {
        errors[row.rowKey] = `${matchedRole.name} requires an Outlet assignment.`;
        continue;
      }
      payload.push({
        roleId: row.roleId,
        outletId: row.outletId,
        ...(uuidCheck.safeParse(row.businessId).success ? { businessId: row.businessId } : {}),
      });
    } else if (matchedRole?.scope === 'PLATFORM') {
      payload.push({ roleId: row.roleId });
    } else {
      // Fallback when actor lacks roles.manage directory metadata
      const next: RoleAssignmentPayload = { roleId: row.roleId };
      if (uuidCheck.safeParse(row.businessId).success) next.businessId = row.businessId;
      if (uuidCheck.safeParse(row.outletId).success) next.outletId = row.outletId;
      payload.push(next);
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    payload,
  };
}

export function toCreateUserPayload(
  values: CreateUserFormValues,
  roleAssignments: RoleAssignmentPayload[],
): CreateUserPayload {
  return {
    name: values.name.trim(),
    email: values.email.trim(),
    username: values.username.trim(),
    phone: normalizeOptionalString(values.phone, 'create') ?? undefined,
    password: values.password,
    ...(values.businessIds.length > 0 ? { businessIds: values.businessIds } : {}),
    ...(values.outletIds.length > 0 ? { outletIds: values.outletIds } : {}),
    ...(roleAssignments.length > 0 ? { roleAssignments } : {}),
  };
}

export function toUpdateUserPayload(values: UpdateUserFormValues): UpdateUserPayload {
  return {
    name: values.name.trim(),
    email: values.email.trim(),
    username: values.username.trim(),
    phone: normalizeOptionalString(values.phone, 'update'),
    businessIds: values.businessIds,
    outletIds: values.outletIds,
  };
}
