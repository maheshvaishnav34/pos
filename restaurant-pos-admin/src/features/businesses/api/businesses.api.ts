import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { BusinessStatus } from '@/types/auth.types.js';
import type {
  Business,
  BusinessSettings,
  BusinessUserAssignment,
  BusinessUserRemovalResult,
} from '@/types/business.types.js';
import type { User } from '@/types/rbac.types.js';

export interface ListBusinessesParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: BusinessStatus;
  businessType?: string;
  city?: string;
  country?: string;
  isActive?: boolean;
}

export interface CreateBusinessPayload {
  businessName: string;
  legalName?: string;
  businessCode: string;
  businessType?: string;
  email?: string;
  phone?: string;
  website?: string;
  logo?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postalCode?: string;
  taxRegistrationNumber?: string;
}

export interface UpdateBusinessPayload {
  businessName?: string;
  legalName?: string | null;
  businessCode?: string;
  businessType?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  logo?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  taxRegistrationNumber?: string | null;
}

export interface UpdateBusinessSettingsPayload {
  displayName?: string | null;
  logo?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  website?: string | null;
  registeredAddress?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  postalCode?: string | null;
  defaultCurrency?: string;
  timezone?: string;
  taxRegistrationNumber?: string | null;
  taxRegistrationLabel?: string | null;
  preferences?: Record<string, unknown> | null;
}

export interface ListBusinessUsersParams {
  page?: number;
  limit?: number;
  search?: string;
}

export const businessesApi = {
  list: (params: ListBusinessesParams = {}) =>
    apiGet<PaginatedResult<Business>>('/businesses', {
      params: cleanQueryParams(params),
    }),

  getById: (id: string) => apiGet<Business>(`/businesses/${id}`),

  create: (payload: CreateBusinessPayload) =>
    apiPost<Business, CreateBusinessPayload>('/businesses', payload),

  update: (id: string, payload: UpdateBusinessPayload) =>
    apiPatch<Business, UpdateBusinessPayload>(`/businesses/${id}`, payload),

  updateStatus: (id: string, status: BusinessStatus) =>
    apiPatch<Business, { status: BusinessStatus }>(`/businesses/${id}/status`, { status }),

  getSettings: (businessId: string) =>
    apiGet<BusinessSettings>(`/businesses/${businessId}/settings`),

  updateSettings: (businessId: string, payload: UpdateBusinessSettingsPayload) =>
    apiPatch<BusinessSettings, UpdateBusinessSettingsPayload>(
      `/businesses/${businessId}/settings`,
      payload,
    ),

  listUsers: (businessId: string, params: ListBusinessUsersParams = {}) =>
    apiGet<PaginatedResult<User>>(`/businesses/${businessId}/users`, {
      params: cleanQueryParams(params),
    }),

  assignUser: (businessId: string, userId: string, isOwner = false) =>
    apiPost<BusinessUserAssignment, { isOwner?: boolean }>(
      `/businesses/${businessId}/users/${userId}`,
      { isOwner },
    ),

  removeUser: (businessId: string, userId: string) =>
    apiDelete<BusinessUserRemovalResult>(`/businesses/${businessId}/users/${userId}`),

  searchSystemUsers: (search?: string) =>
    apiGet<PaginatedResult<User>>('/users', {
      params: cleanQueryParams({ search, limit: 25 }),
    }),
};
