import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';

export interface OnlineOrderRecord {
  id: string;
  orderNumber: string;
  orderType: string;
  status: string;
  aggregatorPlatform?: string | null;
  aggregatorOrderId?: string | null;
  deliveryStatus?: string | null;
  totalAmount: string;
  aggregatorCommissionPercent?: string;
  aggregatorCommissionAmount?: string;
  netOrderValue?: string;
  guestName?: string | null;
  guestPhone?: string | null;
  promisedAt?: string | null;
  createdAt: string;
}

export interface OnlineReconciliationSummary {
  platforms: Array<{
    platform: string;
    ordersCount: number;
    grossSales: string;
    commissionTotal: string;
    discountTotal: string;
    netReceivable: string;
  }>;
  payouts: Array<{
    id: string;
    platform: string;
    periodStart: string;
    periodEnd: string;
    grossSales: string;
    commissionTotal: string;
    netReceivable: string;
    status: string;
    payoutReference?: string | null;
  }>;
}

export const onlineOrdersApi = {
  list: async (
    outletId: string,
    params: { platform?: string; deliveryStatus?: string; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<OnlineOrderRecord>> => {
    const raw = await apiGet<
      PaginatedResult<OnlineOrderRecord> | FlatPaginatedResult<OnlineOrderRecord>
    >(`/outlets/${outletId}/online-orders`, { params: cleanQueryParams(params) });
    return normalizePaginatedResult(raw);
  },

  accept: (orderId: string, prepMinutes = 25) =>
    apiPatch<OnlineOrderRecord>(`/online-orders/${orderId}/accept`, { prepMinutes }),

  reject: (orderId: string, reason: string) =>
    apiPatch<OnlineOrderRecord>(`/online-orders/${orderId}/reject`, { reason }),

  updateDeliveryStatus: (orderId: string, deliveryStatus: string) =>
    apiPatch<OnlineOrderRecord>(`/online-orders/${orderId}/delivery-status`, { deliveryStatus }),

  getReconciliation: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<OnlineReconciliationSummary>(`/businesses/${businessId}/online-orders/reconciliation`, {
      params: cleanQueryParams(params),
    }),

  createPayout: (
    businessId: string,
    payload: {
      platform: string;
      periodStart: string;
      periodEnd: string;
      grossSales: string;
      commissionTotal: string;
      discountFunded?: string;
      payoutReference?: string;
    },
  ) => apiPost<unknown>(`/businesses/${businessId}/online-orders/payouts`, payload),
};
