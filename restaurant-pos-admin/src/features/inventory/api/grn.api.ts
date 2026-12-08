import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { GrnRecord, IngredientUnit, QualityStatus } from '../types/inventory.types.js';

export const grnApi = {
  list: async (
    outletId: string,
    params: { status?: string; purchaseOrderId?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<GrnRecord>> => {
    const raw = await apiGet<PaginatedResult<GrnRecord> | FlatPaginatedResult<GrnRecord>>(
      `/outlets/${outletId}/grn`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  create: (
    outletId: string,
    payload: {
      purchaseOrderId: string;
      notes?: string;
      items: Array<{
        purchaseOrderItemId: string;
        ingredientId: string;
        receivedQty: number;
        unit: IngredientUnit;
        unitCost: number;
        batchNumber?: string;
        expiryDate?: string;
        qualityStatus: QualityStatus;
        rejectionReason?: string;
      }>;
    },
  ) => apiPost<GrnRecord>(`/outlets/${outletId}/grn`, payload),

  confirm: (id: string) => apiPatch<GrnRecord>(`/grn/${id}/confirm`, {}),
};
