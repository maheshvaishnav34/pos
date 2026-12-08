import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { ConsentChannel, CustomerProfile, CustomerStatus } from '../types/crm.types.js';

export const customersApi = {
  list: async (
    businessId: string,
    params: { search?: string; status?: CustomerStatus; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<CustomerProfile>> => {
    const raw = await apiGet<
      PaginatedResult<CustomerProfile> | FlatPaginatedResult<CustomerProfile>
    >(`/businesses/${businessId}/customers`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  getById: (businessId: string, id: string) =>
    apiGet<CustomerProfile>(`/businesses/${businessId}/customers/${id}`),

  create: (
    businessId: string,
    payload: {
      name: string;
      phone: string;
      email?: string;
      dateOfBirth?: string;
      anniversary?: string;
      notes?: string;
    },
  ) => apiPost<CustomerProfile>(`/businesses/${businessId}/customers`, payload),

  update: (
    businessId: string,
    id: string,
    payload: Partial<{
      name: string;
      phone: string;
      email: string;
      dateOfBirth: string;
      anniversary: string;
      status: CustomerStatus;
      notes: string;
    }>,
  ) => apiPatch<CustomerProfile>(`/businesses/${businessId}/customers/${id}`, payload),

  updateConsents: (
    customerId: string,
    consents: Array<{ channel: ConsentChannel; isGranted: boolean; consentSource?: string }>,
  ) => apiPatch<CustomerProfile>(`/customers/${customerId}/consents`, { consents }),

  getCustomerOrders: (customerId: string) =>
    apiGet<{
      customerId: string;
      totalVisits: number;
      totalSpend: string;
      orders: Array<{
        id: string;
        orderNumber: string;
        orderType: string;
        status: string;
        totalAmount: string;
        createdAt: string;
      }>;
    }>(`/customers/${customerId}/orders`),

  exportGdpr: (businessId: string) =>
    apiGet<{
      totalMatched: number;
      exportedCount: number;
      excludedCount: number;
      items: CustomerProfile[];
    }>(`/businesses/${businessId}/customers/export`),

  mergeCustomers: (
    businessId: string,
    payload: { primaryCustomerId: string; duplicateCustomerId: string },
  ) => apiPost<CustomerProfile>(`/businesses/${businessId}/customers/merge`, payload),
};
