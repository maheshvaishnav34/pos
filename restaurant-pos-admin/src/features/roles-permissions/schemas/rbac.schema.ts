import { normalizeOptionalString } from '@/lib/form-utils.js';
import { z } from 'zod';
import type {
  CreatePermissionPayload,
  CreateRolePayload,
  UpdateRolePayload,
} from '../api/rbac.api.js';

export const ROLE_CODE_REGEX = /^[A-Z][A-Z0-9_]{1,63}$/;
export const PERMISSION_CODE_REGEX = /^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
export const MODULE_CODE_REGEX = /^[a-z][a-z0-9_]*$/;

export const createRoleSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      ROLE_CODE_REGEX,
      'Role code must be 2–64 uppercase alphanumeric or underscore characters',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(100, 'Role name cannot exceed 100 characters'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters'),
  scope: z.enum(['PLATFORM', 'BUSINESS', 'OUTLET']),
  hierarchyLevel: z
    .number({ invalid_type_error: 'Hierarchy level must be an integer' })
    .int('Hierarchy level must be an integer')
    .min(2, 'Hierarchy level must be at least 2')
    .max(1000, 'Hierarchy level cannot exceed 1000'),
});

export const updateRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(100, 'Role name cannot exceed 100 characters'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters'),
  isActive: z.boolean(),
  hierarchyLevel: z
    .number({ invalid_type_error: 'Hierarchy level must be an integer' })
    .int('Hierarchy level must be an integer')
    .min(1, 'Hierarchy level must be at least 1')
    .max(1000, 'Hierarchy level cannot exceed 1000'),
});

export const roleFormSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      ROLE_CODE_REGEX,
      'Role code must be 2–64 uppercase alphanumeric or underscore characters',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Role name must be at least 2 characters')
    .max(100, 'Role name cannot exceed 100 characters'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters'),
  scope: z.enum(['PLATFORM', 'BUSINESS', 'OUTLET']),
  hierarchyLevel: z
    .number({ invalid_type_error: 'Hierarchy level must be an integer' })
    .int('Hierarchy level must be an integer')
    .min(1, 'Hierarchy level must be at least 1')
    .max(1000, 'Hierarchy level cannot exceed 1000'),
  isActive: z.boolean(),
});

export type RoleFormValues = z.infer<typeof roleFormSchema>;
export type CreateRoleFormValues = z.infer<typeof createRoleSchema>;
export type UpdateRoleFormValues = z.infer<typeof updateRoleSchema>;

export function buildRoleFormSchema(isEdit: boolean) {
  return roleFormSchema.refine((values) => isEdit || values.hierarchyLevel >= 2, {
    path: ['hierarchyLevel'],
    message: 'Hierarchy level must be at least 2 for custom roles',
  });
}

export function toCreateRolePayload(values: CreateRoleFormValues): CreateRolePayload {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    description: normalizeOptionalString(values.description, 'create') ?? undefined,
    scope: values.scope,
    hierarchyLevel: values.hierarchyLevel,
  };
}

export function toUpdateRolePayload(
  values: UpdateRoleFormValues,
  isSystem: boolean,
): UpdateRolePayload {
  return {
    name: values.name.trim(),
    ...(values.description.trim() ? { description: values.description.trim() } : {}),
    isActive: values.isActive,
    ...(isSystem ? {} : { hierarchyLevel: values.hierarchyLevel }),
  };
}

export const createPermissionSchema = z.object({
  code: z
    .string()
    .trim()
    .toLowerCase()
    .max(100, 'Permission code cannot exceed 100 characters')
    .regex(
      PERMISSION_CODE_REGEX,
      'Permission code must use <module>.<action> lowercase snake_case format',
    ),
  name: z
    .string()
    .trim()
    .min(2, 'Permission name must be at least 2 characters')
    .max(120, 'Permission name cannot exceed 120 characters'),
  module: z
    .string()
    .trim()
    .toLowerCase()
    .max(64, 'Module cannot exceed 64 characters')
    .regex(MODULE_CODE_REGEX, 'Module must use lowercase letters, digits, or underscores'),
  description: z.string().trim().max(500, 'Description cannot exceed 500 characters'),
});

export type CreatePermissionFormValues = z.infer<typeof createPermissionSchema>;

export function toCreatePermissionPayload(
  values: CreatePermissionFormValues,
): CreatePermissionPayload {
  return {
    code: values.code.trim().toLowerCase(),
    name: values.name.trim(),
    module: values.module.trim().toLowerCase(),
    description: normalizeOptionalString(values.description, 'create') ?? undefined,
  };
}
