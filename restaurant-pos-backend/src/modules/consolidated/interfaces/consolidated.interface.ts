export interface OutletComparisonItem {
  outletId: string;
  outletName: string;
  outletCode: string;
  orderCount: number;
  completedOrdersCount: number;
  netSales: string;
  averageOrderValue: string;
  paymentsCollected: string;
  refundsCompleted: string;
  unacknowledgedAlerts: number;
  attendanceWorkMinutes: number;
}

export interface ConsolidatedSalesResponse {
  businessId: string;
  from: string;
  to: string;
  outletIds: string[];
  totalOrders: number;
  grossSales: string;
  totalDiscounts: string;
  totalTax: string;
  serviceCharge: string;
  netSales: string;
  averageOrderValue: string;
  byOutlet: Array<{
    outletId: string;
    outletName: string;
    ordersCount: number;
    netSales: string;
  }>;
  cached: boolean;
}
