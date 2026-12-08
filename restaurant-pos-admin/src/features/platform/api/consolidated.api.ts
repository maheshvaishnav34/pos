import { apiGet } from '@/lib/api-client.js';
import { cleanQueryParams } from '@/lib/form-utils.js';
import type {
  ConsolidatedInventoryReport,
  ConsolidatedOrdersReport,
  ConsolidatedOutletComparisonReport,
  ConsolidatedPaymentsReport,
  ConsolidatedSalesReport,
  ConsolidatedStaffReport,
} from '../types/platform.types.js';

export const consolidatedApi = {
  getSales: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<ConsolidatedSalesReport>(`/businesses/${businessId}/consolidated/sales`, {
      params: cleanQueryParams(params),
    }),

  getOrders: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<ConsolidatedOrdersReport>(`/businesses/${businessId}/consolidated/orders`, {
      params: cleanQueryParams(params),
    }),

  getPayments: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<ConsolidatedPaymentsReport>(`/businesses/${businessId}/consolidated/payments`, {
      params: cleanQueryParams(params),
    }),

  getInventory: (businessId: string) =>
    apiGet<ConsolidatedInventoryReport>(`/businesses/${businessId}/consolidated/inventory`),

  getStaff: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<ConsolidatedStaffReport>(`/businesses/${businessId}/consolidated/staff`, {
      params: cleanQueryParams(params),
    }),

  getOutletComparison: (businessId: string, params: { from?: string; to?: string } = {}) =>
    apiGet<ConsolidatedOutletComparisonReport>(
      `/businesses/${businessId}/consolidated/outlet-comparison`,
      { params: cleanQueryParams(params) },
    ),
};
