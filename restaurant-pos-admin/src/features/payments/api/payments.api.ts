import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type {
  CollectPaymentResult,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PosOrderSummary,
} from '../types/payments.types.js';

export interface CollectTenderItem {
  paymentMethod: PaymentMethod;
  amount: string;
  referenceNumber?: string;
  notes?: string;
}

export const paymentsApi = {
  listOutletOrders: (
    outletId: string,
    params: { status?: string; search?: string; page?: number; limit?: number } = {},
  ) =>
    apiGet<PaginatedResult<PosOrderSummary>>(`/outlets/${outletId}/orders`, {
      params: cleanQueryParams(params),
    }),

  collectPayment: (
    orderId: string,
    payload: { payments: CollectTenderItem[]; notes?: string; shiftId?: string },
  ) => apiPost<CollectPaymentResult>(`/orders/${orderId}/payments`, payload),

  getOrderPayments: (orderId: string) =>
    apiGet<{ payments: PaymentRecord[] } | PaymentRecord[]>(`/orders/${orderId}/payments`),

  listOutletPayments: (
    outletId: string,
    params: {
      paymentMethod?: PaymentMethod;
      status?: PaymentStatus;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    } = {},
  ) =>
    apiGet<PaginatedResult<PaymentRecord>>(`/outlets/${outletId}/payments`, {
      params: cleanQueryParams(params),
    }),

  voidPayment: (paymentId: string, reason: string) =>
    apiPatch<PaymentRecord, { reason: string }>(`/payments/${paymentId}/void`, { reason }),
};
