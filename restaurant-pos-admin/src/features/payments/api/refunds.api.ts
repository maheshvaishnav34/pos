import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { RefundRecord, RefundStatus } from '../types/payments.types.js';

export const refundsApi = {
  requestRefund: (paymentId: string, payload: { amount: string; reason: string }) =>
    apiPost<RefundRecord>(`/payments/${paymentId}/refunds`, payload),

  listOutletRefunds: (
    outletId: string,
    params: { status?: RefundStatus; page?: number; limit?: number } = {},
  ) =>
    apiGet<PaginatedResult<RefundRecord>>(`/outlets/${outletId}/refunds`, {
      params: cleanQueryParams(params),
    }),

  approveRefund: (id: string, approvalNotes?: string) =>
    apiPatch<RefundRecord>(`/refunds/${id}/approve`, approvalNotes ? { approvalNotes } : {}),

  rejectRefund: (id: string, approvalNotes: string) =>
    apiPatch<RefundRecord>(`/refunds/${id}/reject`, { approvalNotes }),

  completeRefund: (id: string, approvalNotes?: string) =>
    apiPatch<RefundRecord>(`/refunds/${id}/complete`, approvalNotes ? { approvalNotes } : {}),
};
