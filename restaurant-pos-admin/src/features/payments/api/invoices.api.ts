import { apiGet, apiPost } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { InvoiceRecord, InvoiceStatus } from '../types/payments.types.js';

export const invoicesApi = {
  generateInvoice: (
    orderId: string,
    payload: { guestName?: string; guestPhone?: string; guestGstin?: string } = {},
  ) => apiPost<InvoiceRecord>(`/orders/${orderId}/invoice`, payload),

  getInvoice: (id: string) => apiGet<InvoiceRecord>(`/invoices/${id}`),

  getReceipt: (id: string) => apiGet<Record<string, unknown>>(`/invoices/${id}/receipt`),

  printInvoice: (id: string) => apiPost<InvoiceRecord>(`/invoices/${id}/print`, {}),

  cancelInvoice: (id: string, reason: string) =>
    apiPost<InvoiceRecord, { reason: string }>(`/invoices/${id}/cancel`, { reason }),

  listOutletInvoices: (
    outletId: string,
    params: { status?: InvoiceStatus; page?: number; limit?: number } = {},
  ) =>
    apiGet<PaginatedResult<InvoiceRecord>>(`/outlets/${outletId}/invoices`, {
      params: cleanQueryParams(params),
    }),
};
