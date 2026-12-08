import { apiGet, apiPatch, apiPost, apiPut } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { UserStatus } from '@/types/auth.types.js';
import type { User } from '@/types/rbac.types.js';

export interface ListUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: UserStatus;
  businessId?: string;
  outletId?: string;
}

export interface RoleAssignmentPayload {
  roleId: string;
  businessId?: string;
  outletId?: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  username: string;
  phone?: string;
  password: string;
  businessIds?: string[];
  outletIds?: string[];
  roleAssignments?: RoleAssignmentPayload[];
}

export interface UpdateUserPayload {
  name?: string;
  email?: string;
  username?: string;
  phone?: string | null;
  businessIds?: string[];
  outletIds?: string[];
  roleAssignments?: RoleAssignmentPayload[];
}

export const usersApi = {
  list: (params: ListUsersParams = {}) =>
    apiGet<PaginatedResult<User>>('/users', {
      params: cleanQueryParams(params),
    }),

  getById: (id: string) => apiGet<User>(`/users/${id}`),

  create: (payload: CreateUserPayload) => apiPost<User, CreateUserPayload>('/users', payload),

  update: (id: string, payload: UpdateUserPayload) =>
    apiPatch<User, UpdateUserPayload>(`/users/${id}`, payload),

  updateStatus: (id: string, status: UserStatus) =>
    apiPatch<User, { status: UserStatus }>(`/users/${id}/status`, { status }),

  assignRoles: (id: string, roleAssignments: RoleAssignmentPayload[]) =>
    apiPut<User, { roleAssignments: RoleAssignmentPayload[] }>(`/users/${id}/roles`, {
      roleAssignments,
    }),

  assignOutlets: (id: string, outletIds: string[]) =>
    apiPut<User, { outletIds: string[] }>(`/users/${id}/outlets`, { outletIds }),
};
