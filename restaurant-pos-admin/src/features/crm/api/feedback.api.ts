import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';
import type { FeedbackRating, FeedbackStatus, FeedbackTicket } from '../types/crm.types.js';

export const feedbackApi = {
  list: async (
    outletId: string,
    params: {
      status?: FeedbackStatus;
      rating?: FeedbackRating;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<PaginatedResult<FeedbackTicket>> => {
    const raw = await apiGet<PaginatedResult<FeedbackTicket> | FlatPaginatedResult<FeedbackTicket>>(
      `/outlets/${outletId}/feedback`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  create: (
    outletId: string,
    payload: { rating: FeedbackRating; comment?: string; source?: string },
  ) => apiPost<FeedbackTicket>(`/outlets/${outletId}/feedback`, payload),

  respond: (id: string, payload: { status?: FeedbackStatus; responseNotes: string }) =>
    apiPatch<FeedbackTicket>(`/feedback/${id}/respond`, payload),
};
