import { apiGet, apiPost } from '@/lib/api-client.js';
import { AppApiError } from '@/lib/api-error.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { CashierShift, ShiftStatus } from '../types/payments.types.js';

export const shiftsApi = {
  openShift: (
    outletId: string,
    payload: { openingBalance: string; denominations?: Record<string, unknown> },
  ) => apiPost<CashierShift>(`/outlets/${outletId}/shifts/open`, payload),

  getCurrentShift: async (outletId: string): Promise<CashierShift | null> => {
    try {
      return await apiGet<CashierShift>(`/outlets/${outletId}/shifts/current`);
    } catch (err) {
      if (err instanceof AppApiError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  },

  closeShift: (
    outletId: string,
    payload: {
      closingBalance: string;
      varianceReason?: string;
      denominations?: Record<string, unknown>;
      shiftId?: string;
    },
  ) => apiPost<CashierShift>(`/outlets/${outletId}/shifts/close`, payload),

  listShifts: (
    outletId: string,
    params: { status?: ShiftStatus; page?: number; limit?: number } = {},
  ) =>
    apiGet<PaginatedResult<CashierShift>>(`/outlets/${outletId}/shifts`, {
      params: cleanQueryParams(params),
    }),

  getShiftById: (outletId: string, id: string) =>
    apiGet<CashierShift>(`/outlets/${outletId}/shifts/${id}`),
};
