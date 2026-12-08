import type { OutletStatus } from './auth.types.js';
import type { PaginationMeta } from './api.types.js';

export type DashboardPeriodPreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7_DAYS'
  | 'LAST_30_DAYS'
  | 'THIS_MONTH'
  | 'PREVIOUS_MONTH'
  | 'CUSTOM';

export type DashboardScopeType = 'PLATFORM' | 'BUSINESS' | 'OUTLET';
export type ModuleDependencyState = 'READY' | 'NOT_IMPLEMENTED';

export interface DashboardScopeMetadata {
  scopeType: DashboardScopeType;
  businessIds: string[];
  outletIds: string[];
  currency: string;
  timezone: string;
}

export interface DashboardDateRange {
  period: DashboardPeriodPreset;
  timezone: string;
  startLocalDate: string;
  endLocalDate: string;
  dayCount: number;
  startUtc: string;
  endUtc: string;
}

export interface DashboardDependency {
  module: 'businesses' | 'outlets' | 'orders' | 'payments' | 'menu';
  status: ModuleDependencyState;
  requiredStep: string;
  note: string;
}

export interface PeriodComparison {
  isDataAvailable: boolean;
  isGrowthReliable: boolean;
  reason: string | null;
  previousStartLocalDate: string;
  previousEndLocalDate: string;
  currentPeriodSales: number | null;
  previousPeriodSales: number | null;
  salesGrowthPercentage: number | null;
  currentPeriodOrders: number | null;
  previousPeriodOrders: number | null;
  orderGrowthPercentage: number | null;
}

export interface DashboardSummaryResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  metrics: {
    totalSales: number | null;
    grossSales: number | null;
    netSales: number | null;
    totalOrders: number | null;
    completedOrders: number | null;
    pendingOrders: number | null;
    cancelledOrders: number | null;
    averageOrderValue: number | null;
    totalTaxCollected: number | null;
    activeOutlets: number;
    totalOutlets: number;
  };
  periodComparison: PeriodComparison;
  dependencies: DashboardDependency[];
}

export interface SalesAnalyticsResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  totalSales: number | null;
  numberOfOrders: number | null;
  averageOrderValue: number | null;
  series: Array<{
    date: string;
    sales: number | null;
    orderCount: number | null;
    averageOrderValue: number | null;
  }>;
  periodComparison: PeriodComparison;
  dependencies: DashboardDependency[];
}

export interface OrderAnalyticsResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  totalOrders: number | null;
  completedOrders: number | null;
  pendingOrders: number | null;
  cancelledOrders: number | null;
  averageOrdersPerDay: number | null;
  statusBreakdown: Array<{ status: string; count: number; percentage: number }>;
  periodComparison: PeriodComparison;
  dependencies: DashboardDependency[];
}

export interface RevenueAnalyticsResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  metrics: {
    grossSales: number | null;
    discounts: number | null;
    taxes: number | null;
    refunds: number | null;
    netSales: number | null;
    paymentMethodBreakdown: Array<{
      method: string;
      amount: number;
      transactionCount: number;
      sharePercentage: number;
    }>;
  };
  formulas: Record<string, string>;
  dependencies: DashboardDependency[];
}

export interface OutletAnalyticsResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  outlets: Array<{
    outletId: string;
    businessId: string;
    outletName: string;
    outletCode: string;
    status: OutletStatus;
    city: string | null;
    timezone: string;
    sales: number | null;
    ordersCount: number | null;
    averageOrderValue: number | null;
    salesSharePercentage: number | null;
  }>;
  dependencies: DashboardDependency[];
}

export interface RecentOrdersResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  items: Array<{
    id: string;
    orderNumber: string;
    businessId: string;
    outletId: string;
    outletName: string;
    status: string;
    totalAmount: number;
    taxAmount: number;
    discountAmount: number;
    paymentStatus: string | null;
    createdAt: string;
  }>;
  meta: PaginationMeta;
  dependencies: DashboardDependency[];
}

export interface TopProductsResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  products: Array<{
    rank: number;
    productId: string;
    productName: string;
    categoryName: string | null;
    quantitySold: number;
    salesAmount: number;
    salesSharePercentage: number;
  }>;
  dependencies: DashboardDependency[];
}

export interface PeriodComparisonResponse {
  scope: DashboardScopeMetadata;
  dateRange: DashboardDateRange;
  comparison: PeriodComparison;
  dependencies: DashboardDependency[];
}
