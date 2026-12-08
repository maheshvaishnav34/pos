import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { RoleScope } from '@/types/auth.types.js';
import type { Permission, Role } from '@/types/rbac.types.js';

export type PermissionAssignmentMode = 'replace' | 'add' | 'remove';

export interface ListRolesParams {
  page?: number;
  limit?: number;
  search?: string;
  scope?: RoleScope;
  isActive?: boolean;
}

export interface CreateRolePayload {
  code: string;
  name: string;
  description?: string;
  scope?: RoleScope;
  hierarchyLevel?: number;
  permissionIds?: string[];
}

export interface UpdateRolePayload {
  name?: string;
  description?: string;
  isActive?: boolean;
  hierarchyLevel?: number;
}

export interface ListPermissionsParams {
  module?: string;
  search?: string;
}

export interface CreatePermissionPayload {
  code: string;
  name: string;
  module: string;
  description?: string;
}

export const rbacApi = {
  listRoles: (params: ListRolesParams = {}) =>
    apiGet<PaginatedResult<Role>>('/roles', {
      params: cleanQueryParams(params),
    }),

  getRoleById: (id: string) => apiGet<Role>(`/roles/${id}`),

  createRole: (payload: CreateRolePayload) => apiPost<Role, CreateRolePayload>('/roles', payload),

  updateRole: (id: string, payload: UpdateRolePayload) =>
    apiPatch<Role, UpdateRolePayload>(`/roles/${id}`, payload),

  deleteRole: (id: string) => apiDelete<{ deleted: true; id: string }>(`/roles/${id}`),

  updateRolePermissions: (
    id: string,
    payload: { permissionIds: string[]; mode?: PermissionAssignmentMode },
  ) =>
    apiPut<Role, { permissionIds: string[]; mode?: PermissionAssignmentMode }>(
      `/roles/${id}/permissions`,
      payload,
    ),

  removeRolePermission: (id: string, permissionId: string) =>
    apiDelete<Role>(`/roles/${id}/permissions/${permissionId}`),

  listPermissions: (params: ListPermissionsParams = {}) =>
    apiGet<Permission[]>('/permissions', {
      params: cleanQueryParams(params),
    }),

  createPermission: (payload: CreatePermissionPayload) =>
    apiPost<Permission, CreatePermissionPayload>('/permissions', payload),
};
