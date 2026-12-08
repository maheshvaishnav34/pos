import { apiGet } from '@/lib/api-client.js';
import type {
  DashboardPeriodPreset,
  DashboardSummaryResponse,
  OrderAnalyticsResponse,
  OutletAnalyticsResponse,
  PeriodComparisonResponse,
  RecentOrdersResponse,
  RevenueAnalyticsResponse,
  SalesAnalyticsResponse,
  TopProductsResponse,
} from '@/types/dashboard.types.js';

export interface DashboardFilterParams {
  businessId?: string;
  outletId?: string;
  period?: DashboardPeriodPreset;
  startDate?: string;
  endDate?: string;
  timezone?: string;
}

export interface RecentOrdersFilterParams extends DashboardFilterParams {
  page?: number;
  limit?: number;
  status?: string;
}

export interface TopProductsFilterParams extends DashboardFilterParams {
  limit?: number;
}

function cleanParams(
  params: Record<string, string | number | undefined>,
): Record<string, string | number> {
  const cleaned: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export const dashboardApi = {
  getSummary: (params: DashboardFilterParams) =>
    apiGet<DashboardSummaryResponse>('/dashboard/summary', {
      params: cleanParams({ ...params }),
    }),

  getSales: (params: DashboardFilterParams) =>
    apiGet<SalesAnalyticsResponse>('/dashboard/sales', {
      params: cleanParams({ ...params }),
    }),

  getOrders: (params: DashboardFilterParams) =>
    apiGet<OrderAnalyticsResponse>('/dashboard/orders', {
      params: cleanParams({ ...params }),
    }),

  getRevenue: (params: DashboardFilterParams) =>
    apiGet<RevenueAnalyticsResponse>('/dashboard/revenue', {
      params: cleanParams({ ...params }),
    }),

  getOutlets: (params: DashboardFilterParams) =>
    apiGet<OutletAnalyticsResponse>('/dashboard/outlets', {
      params: cleanParams({ ...params }),
    }),

  getRecentOrders: (params: RecentOrdersFilterParams) =>
    apiGet<RecentOrdersResponse>('/dashboard/recent-orders', {
      params: cleanParams({ ...params }),
    }),

  getTopProducts: (params: TopProductsFilterParams) =>
    apiGet<TopProductsResponse>('/dashboard/top-products', {
      params: cleanParams({ ...params }),
    }),

  getComparison: (params: DashboardFilterParams) =>
    apiGet<PeriodComparisonResponse>('/dashboard/comparison', {
      params: cleanParams({ ...params }),
    }),
};
