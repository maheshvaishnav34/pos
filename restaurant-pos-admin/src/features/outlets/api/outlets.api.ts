import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { OutletOperationalStatus, OutletStatus } from '@/types/auth.types.js';
import type {
  Outlet,
  OutletSettings,
  OutletUserAssignment,
  OutletUserRemovalResult,
  UserOutletsListResult,
} from '@/types/outlet.types.js';
import type { User } from '@/types/rbac.types.js';

export interface ListOutletsParams {
  page?: number;
  limit?: number;
  search?: string;
  businessId?: string;
  status?: OutletStatus;
  outletType?: string;
  city?: string;
  isActive?: boolean;
}

export interface CreateOutletPayload {
  outletName: string;
  outletCode: string;
  outletType?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  gstin?: string;
  openingTime?: string;
  closingTime?: string;
  timezone?: string;
}

export interface UpdateOutletPayload {
  outletName?: string;
  outletCode?: string;
  outletType?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  gstin?: string | null;
  openingTime?: string | null;
  closingTime?: string | null;
  timezone?: string | null;
}

export interface UpdateOutletSettingsPayload {
  contactEmail?: string | null;
  contactPhone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  openingTime?: string | null;
  closingTime?: string | null;
  timezone?: string;
  gstin?: string | null;
  receiptFooter?: string | null;
  operationalStatus?: OutletOperationalStatus;
  preferences?: Record<string, unknown> | null;
}

export interface ListOutletUsersParams {
  page?: number;
  limit?: number;
  search?: string;
}

export const outletsApi = {
  list: (params: ListOutletsParams = {}) =>
    apiGet<PaginatedResult<Outlet>>('/outlets', {
      params: cleanQueryParams(params),
    }),

  listByBusiness: (businessId: string, params: Omit<ListOutletsParams, 'businessId'> = {}) =>
    apiGet<PaginatedResult<Outlet>>(`/businesses/${businessId}/outlets`, {
      params: cleanQueryParams(params),
    }),

  getById: (id: string) => apiGet<Outlet>(`/outlets/${id}`),

  create: (businessId: string, payload: CreateOutletPayload) =>
    apiPost<Outlet, CreateOutletPayload>(`/businesses/${businessId}/outlets`, payload),

  update: (id: string, payload: UpdateOutletPayload) =>
    apiPatch<Outlet, UpdateOutletPayload>(`/outlets/${id}`, payload),

  updateStatus: (id: string, status: OutletStatus) =>
    apiPatch<Outlet, { status: OutletStatus }>(`/outlets/${id}/status`, { status }),

  getSettings: (outletId: string) => apiGet<OutletSettings>(`/outlets/${outletId}/settings`),

  updateSettings: (outletId: string, payload: UpdateOutletSettingsPayload) =>
    apiPatch<OutletSettings, UpdateOutletSettingsPayload>(`/outlets/${outletId}/settings`, payload),

  listUsers: (outletId: string, params: ListOutletUsersParams = {}) =>
    apiGet<PaginatedResult<User>>(`/outlets/${outletId}/users`, {
      params: cleanQueryParams(params),
    }),

  assignUser: (outletId: string, userId: string) =>
    apiPost<OutletUserAssignment>(`/outlets/${outletId}/users/${userId}`),

  removeUser: (outletId: string, userId: string) =>
    apiDelete<OutletUserRemovalResult>(`/outlets/${outletId}/users/${userId}`),

  getUserOutlets: (userId: string) => apiGet<UserOutletsListResult>(`/users/${userId}/outlets`),

  assignMultipleOutlets: (userId: string, outletIds: string[]) =>
    apiPost<UserOutletsListResult, { outletIds: string[] }>(`/users/${userId}/outlets`, {
      outletIds,
    }),

  searchSystemUsers: (search?: string) =>
    apiGet<PaginatedResult<User>>('/users', {
      params: cleanQueryParams({ search, limit: 50 }),
    }),
};
