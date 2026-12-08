export const ORDER_ANALYTICS_PORT = Symbol('ORDER_ANALYTICS_PORT');
export const PAYMENT_ANALYTICS_PORT = Symbol('PAYMENT_ANALYTICS_PORT');
export const MENU_ANALYTICS_PORT = Symbol('MENU_ANALYTICS_PORT');

export type ModuleDependencyState = 'READY' | 'NOT_IMPLEMENTED';

export interface DashboardDependencyStatus {
  module: 'businesses' | 'outlets' | 'orders' | 'payments' | 'menu';
  status: ModuleDependencyState;
  requiredStep: string;
  note: string;
}

export interface AnalyticsScopeFilter {
  businessIds: string[];
  outletIds: string[];
  startDate: Date;
  endDate: Date;
  timezone: string;
}

export interface OrderSummaryAggregate {
  totalSales: number;
  grossSales: number;
  netSales: number;
  totalOrders: number;
  completedOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  totalTaxCollected: number;
  isComplete?: boolean;
}

export interface DailySalesBucketRecord {
  localDate: string;
  sales: number;
  orderCount: number;
}

export interface OrderStatusBreakdownRecord {
  status: string;
  count: number;
}

export interface OutletSalesAggregateRecord {
  outletId: string;
  sales: number;
  orderCount: number;
}

export interface RecentOrdersSourceQuery extends AnalyticsScopeFilter {
  status?: string;
  page: number;
  limit: number;
}

export interface RecentOrderRecord {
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
  createdAt: Date;
}

export interface PaginatedRecentOrdersSourceResult {
  items: RecentOrderRecord[];
  total: number;
}

export interface PaymentMethodBreakdownRecord {
  method: string;
  amount: number;
  transactionCount: number;
}

export interface RevenueAggregateRecord {
  grossSales: number;
  discounts: number;
  taxes: number;
  refunds: number;
  netSales: number;
  paymentMethodBreakdown: PaymentMethodBreakdownRecord[];
  isComplete?: boolean;
}

export interface TopProductsSourceQuery extends AnalyticsScopeFilter {
  limit: number;
}

export interface TopProductRecord {
  productId: string;
  productName: string;
  categoryName: string | null;
  quantitySold: number;
  salesAmount: number;
}

export interface OrderAnalyticsPort {
  isAvailable(): boolean;
  getSummaryMetrics(filter: AnalyticsScopeFilter): Promise<OrderSummaryAggregate | null>;
  getDailySalesBuckets(filter: AnalyticsScopeFilter): Promise<DailySalesBucketRecord[] | null>;
  getOrderStatusBreakdown(
    filter: AnalyticsScopeFilter,
  ): Promise<OrderStatusBreakdownRecord[] | null>;
  getOutletSalesAggregates(
    filter: AnalyticsScopeFilter,
  ): Promise<OutletSalesAggregateRecord[] | null>;
  getRecentOrders(
    query: RecentOrdersSourceQuery,
  ): Promise<PaginatedRecentOrdersSourceResult | null>;
}

export interface PaymentAnalyticsPort {
  isAvailable(): boolean;
  getRevenueMetrics(filter: AnalyticsScopeFilter): Promise<RevenueAggregateRecord | null>;
}

export interface MenuAnalyticsPort {
  isAvailable(): boolean;
  getTopProducts(query: TopProductsSourceQuery): Promise<TopProductRecord[] | null>;
}
