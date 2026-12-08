import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { IngredientUnit, PurchaseOrderRecord } from '../types/inventory.types.js';

export const purchaseOrdersApi = {
  list: async (
    outletId: string,
    params: { status?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<PurchaseOrderRecord>> => {
    const raw = await apiGet<
      PaginatedResult<PurchaseOrderRecord> | FlatPaginatedResult<PurchaseOrderRecord>
    >(`/outlets/${outletId}/purchase-orders`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  getById: (outletId: string, id: string) =>
    apiGet<PurchaseOrderRecord>(`/outlets/${outletId}/purchase-orders/${id}`),

  create: (
    outletId: string,
    payload: {
      supplierId: string;
      expectedDate?: string;
      notes?: string;
      items: Array<{
        ingredientId: string;
        orderedQty: number;
        unit: IngredientUnit;
        unitCost: number;
      }>;
    },
  ) => apiPost<PurchaseOrderRecord>(`/outlets/${outletId}/purchase-orders`, payload),

  submit: (id: string) => apiPatch<PurchaseOrderRecord>(`/purchase-orders/${id}/submit`, {}),

  approve: (id: string) => apiPatch<PurchaseOrderRecord>(`/purchase-orders/${id}/approve`, {}),

  cancel: (id: string, cancelReason: string) =>
    apiPatch<PurchaseOrderRecord, { cancelReason: string }>(`/purchase-orders/${id}/cancel`, {
      cancelReason,
    }),
};
