import { apiGet, apiPost } from '@/lib/api-client.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { DayEndCloseRecord } from '../types/reports.types.js';

export const dayEndApi = {
  getCurrent: (outletId: string) =>
    apiGet<DayEndCloseRecord>(`/outlets/${outletId}/day-end/current`),

  closeDay: (
    outletId: string,
    payload: { businessDate?: string; cashVariance?: string; notes?: string } = {},
  ) => apiPost<DayEndCloseRecord>(`/outlets/${outletId}/day-end/close`, payload),

  lockDay: (outletId: string, businessDate?: string) =>
    apiPost<DayEndCloseRecord>(`/outlets/${outletId}/day-end/lock`, { businessDate }),

  reopenDay: (outletId: string, reason: string, businessDate?: string) =>
    apiPost<DayEndCloseRecord>(`/outlets/${outletId}/day-end/reopen`, { reason, businessDate }),

  getHistory: async (outletId: string, page = 1): Promise<PaginatedResult<DayEndCloseRecord>> => {
    const raw = await apiGet<
      PaginatedResult<DayEndCloseRecord> | FlatPaginatedResult<DayEndCloseRecord>
    >(`/outlets/${outletId}/day-end/history`, { params: { page, limit: 15 } });
    return normalizePaginatedResult(raw);
  },
};
