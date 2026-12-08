import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import {
  normalizePaginatedResult,
  type FlatPaginatedResult,
  type PaginatedResult,
} from '@/types/api.types.js';

export type PosOrderType = 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY' | 'QR_ORDER' | 'PHONE_ORDER';

export interface PosOrderRecord {
  id: string;
  outletId: string;
  orderNumber: string;
  orderType: PosOrderType;
  status: string;
  tableId?: string | null;
  guestName?: string | null;
  guestPhone?: string | null;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  isHeld?: boolean;
  createdAt: string;
  items?: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
  }>;
}

export const ordersApi = {
  listOrders: async (
    outletId: string,
    params: { status?: string; orderType?: PosOrderType; page?: number; limit?: number } = {},
  ): Promise<PaginatedResult<PosOrderRecord>> => {
    const raw = await apiGet<PaginatedResult<PosOrderRecord> | FlatPaginatedResult<PosOrderRecord>>(
      `/outlets/${outletId}/orders`,
      { params: cleanQueryParams(params) },
    );
    return normalizePaginatedResult(raw);
  },

  createOrder: (
    outletId: string,
    payload: {
      orderType: PosOrderType;
      tableId?: string;
      guestName?: string;
      guestPhone?: string;
      notes?: string;
      items?: Array<{ menuItemId: string; variantId?: string; quantity: number; notes?: string }>;
    },
  ) => apiPost<PosOrderRecord>(`/outlets/${outletId}/orders`, payload),

  addOrderItem: (
    orderId: string,
    payload: {
      menuItemId: string;
      variantId?: string;
      quantity: number;
      notes?: string;
      modifiers?: Array<{ modifierOptionId: string; quantity?: number }>;
    },
  ) => apiPost<PosOrderRecord>(`/orders/${orderId}/items`, payload),

  applyDiscount: (
    orderId: string,
    payload: {
      discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
      value: string;
      label: string;
      code?: string;
      approvalReason?: string;
    },
  ) => apiPost<PosOrderRecord>(`/orders/${orderId}/discounts`, payload),

  confirmAndSendKot: (orderId: string) => apiPost<unknown>(`/orders/${orderId}/kot`, {}),

  splitOrder: (
    orderId: string,
    payload: { mode: 'ITEMS' | 'AMOUNT'; itemIds?: string[]; splitAmount?: string },
  ) =>
    apiPost<{ parentOrder: PosOrderRecord; splitOrder: PosOrderRecord }>(
      `/orders/${orderId}/split`,
      payload,
    ),

  mergeOrders: (payload: { targetOrderId: string; sourceOrderIds: string[] }) =>
    apiPost<PosOrderRecord>('/orders/merge', payload),

  transferTable: (orderId: string, toTableId: string) =>
    apiPatch<PosOrderRecord>(`/orders/${orderId}/transfer-table`, { toTableId }),

  holdOrder: (orderId: string) => apiPost<PosOrderRecord>(`/orders/${orderId}/hold`, {}),

  resumeOrder: (orderId: string) => apiPost<PosOrderRecord>(`/orders/${orderId}/resume`, {}),

  syncOfflineOrders: (
    outletId: string,
    entries: Array<{
      idempotencyKey: string;
      clientTempId: string;
      orderType: PosOrderType;
      tableId?: string;
      guestName?: string;
      guestPhone?: string;
      paidAmount?: string;
      paymentMethod?: string;
      items: Array<{ menuItemId: string; variantId?: string; quantity: number; notes?: string }>;
    }>,
  ) =>
    apiPost<{
      syncedCount: number;
      results: Array<{
        clientTempId: string;
        idempotencyKey: string;
        status: 'SYNCED' | 'DEDUPLICATED' | string;
        orderId: string;
        orderNumber: string;
      }>;
    }>(`/outlets/${outletId}/orders/sync-offline`, { entries }),
};
