import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type {
  IngredientRecord,
  IngredientUnit,
  StockAlertRecord,
  StockBalanceRecord,
  StockLedgerEntry,
  StockMovementType,
} from '../types/inventory.types.js';

export const ingredientsApi = {
  listIngredients: async (
    businessId: string,
    params: { search?: string; categoryCode?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<IngredientRecord>> => {
    const raw = await apiGet<
      PaginatedResult<IngredientRecord> | FlatPaginatedResult<IngredientRecord>
    >(`/businesses/${businessId}/ingredients`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  createIngredient: (
    businessId: string,
    payload: {
      name: string;
      code: string;
      description?: string;
      unit: IngredientUnit;
      categoryCode?: string;
      reorderLevel?: number;
      reorderQty?: number;
      standardCost?: number;
    },
  ) => apiPost<IngredientRecord>(`/businesses/${businessId}/ingredients`, payload),

  updateIngredient: (
    businessId: string,
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      unit: IngredientUnit;
      categoryCode: string;
      reorderLevel: number;
      reorderQty: number;
      standardCost: number;
      isActive: boolean;
    }>,
  ) => apiPatch<IngredientRecord>(`/businesses/${businessId}/ingredients/${id}`, payload),

  deleteIngredient: (businessId: string, id: string) =>
    apiDelete(`/businesses/${businessId}/ingredients/${id}`),

  listOutletStock: async (
    outletId: string,
    params: { search?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<StockBalanceRecord>> => {
    const raw = await apiGet<
      PaginatedResult<StockBalanceRecord> | FlatPaginatedResult<StockBalanceRecord>
    >(`/outlets/${outletId}/stock`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  adjustStock: (
    outletId: string,
    payload: {
      ingredientId: string;
      movementType: StockMovementType;
      qty: number;
      unitCost?: number;
      batchNumber?: string;
      expiryDate?: string;
      notes?: string;
    },
  ) => apiPost<StockLedgerEntry>(`/outlets/${outletId}/stock/adjust`, payload),

  transferStock: (
    outletId: string,
    payload: {
      ingredientId: string;
      destinationOutletId: string;
      qty: number;
      batchNumber?: string;
      notes?: string;
    },
  ) => apiPost(`/outlets/${outletId}/stock/transfer`, payload),

  listLedger: async (
    outletId: string,
    params: {
      ingredientId?: string;
      movementType?: StockMovementType;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<PaginatedResult<StockLedgerEntry>> => {
    const raw = await apiGet<
      PaginatedResult<StockLedgerEntry> | FlatPaginatedResult<StockLedgerEntry>
    >(`/outlets/${outletId}/stock/ledger`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  listStockAlerts: (outletId: string) =>
    apiGet<StockAlertRecord[]>(`/outlets/${outletId}/stock/alerts`),

  acknowledgeAlert: (alertId: string, notes?: string) =>
    apiPatch<StockAlertRecord>(`/stock/alerts/${alertId}/acknowledge`, notes ? { notes } : {}),
};
