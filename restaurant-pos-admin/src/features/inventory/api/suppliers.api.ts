import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { SupplierRecord } from '../types/inventory.types.js';

export const suppliersApi = {
  list: async (
    businessId: string,
    params: { search?: string; isActive?: boolean; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<SupplierRecord>> => {
    const raw = await apiGet<PaginatedResult<SupplierRecord> | FlatPaginatedResult<SupplierRecord>>(
      `/businesses/${businessId}/suppliers`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  create: (
    businessId: string,
    payload: {
      name: string;
      code: string;
      contactName?: string;
      email?: string;
      phone?: string;
      address?: string;
      gstin?: string;
      paymentTerms?: string;
    },
  ) => apiPost<SupplierRecord>(`/businesses/${businessId}/suppliers`, payload),

  update: (
    businessId: string,
    id: string,
    payload: Partial<{
      name: string;
      contactName: string;
      email: string;
      phone: string;
      address: string;
      gstin: string;
      paymentTerms: string;
      isActive: boolean;
    }>,
  ) => apiPatch<SupplierRecord>(`/businesses/${businessId}/suppliers/${id}`, payload),

  remove: (businessId: string, id: string) =>
    apiDelete(`/businesses/${businessId}/suppliers/${id}`),
};
