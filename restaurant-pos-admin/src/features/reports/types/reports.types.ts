export interface ReportDateRange {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD
}

export type ReportExportFormat = 'CSV' | 'JSON';
export type BusinessDateStatus = 'OPEN' | 'CLOSED' | 'LOCKED';

export interface SalesSummaryReport {
  outletId: string;
  totalOrders: number;
  completedOrdersCount: number;
  cancelledOrdersCount: number;
  voidedOrdersCount: number;
  totalGuests: number;
  grossSubtotal: string;
  totalDiscount: string;
  totalTax: string;
  totalServiceCharge: string;
  totalDeliveryFee: string;
  netSales: string;
  totalCollected: string;
  averageOrderValue: string;
}

export interface HourlySalesReport {
  outletId: string;
  date: string;
  timezone: string;
  hours: Array<{ hour: number; label: string; orderCount: number; netSales: string }>;
}

export interface CategorySalesRow {
  categoryId: string | null;
  categoryName: string;
  quantitySold: number;
  netSales: string;
}

export interface PaymentSummaryReport {
  outletId: string;
  totalTransactions: number;
  completedTransactions: number;
  totalCollected: string;
  totalRefunded: string;
  voidedAmount: string;
  netCollected: string;
}

export interface PaymentByMethodReport {
  outletId: string;
  methods: Array<{
    paymentMethod: string;
    transactionCount: number;
    grossAmount: string;
    refundedAmount: string;
    netAmount: string;
  }>;
}

export interface CashVarianceReport {
  outletId: string;
  closedShiftsCount: number;
  totalVariance: string;
  shifts: Array<{
    shiftId: string;
    cashierName: string | null;
    openingBalance: string;
    expectedBalance: string | null;
    closingBalance: string | null;
    variance: string;
    varianceReason: string | null;
  }>;
}

export interface InventoryStockStatusReport {
  outletId: string;
  totalIngredients: number;
  lowStockCount: number;
  totalValuation: string;
  items: Array<{
    ingredientId: string;
    name: string;
    code: string;
    unit: string;
    currentQty: string;
    reorderLevel: string;
    avgCost: string;
    stockValue: string;
    isLowStock: boolean;
  }>;
}

export interface MenuFoodCostReport {
  outletId: string;
  totalRevenue: string;
  totalFoodCost: string;
  overallFoodCostPercent: string;
  items: Array<{
    menuItemId: string;
    name: string;
    quantitySold: number;
    revenue: string;
    theoreticalFoodCost: string;
    foodCostPercent: string;
  }>;
}

export interface CustomerNewVsRepeatReport {
  outletId: string;
  totalCompletedOrders: number;
  newCustomerOrders: number;
  repeatCustomerOrders: number;
  anonymousOrders: number;
  newCustomerRevenue: string;
  repeatCustomerRevenue: string;
}

export interface LoyaltyLiabilityReport {
  outletId: string;
  activeCustomersWithPoints: number;
  totalOutstandingPoints: string;
  outletPointsEarned: string;
  outletPointsRedeemed: string;
}

export interface StaffShiftSummaryReport {
  outletId: string;
  totalShifts: number;
  shifts: Array<{
    id: string;
    cashierName: string | null;
    status: string;
    openingBalance: string;
    expectedBalance: string | null;
    closingBalance: string | null;
    variance: string | null;
    openedAt: string;
    closedAt: string | null;
  }>;
}

export interface FinanceSummaryReport {
  outletId: string;
  completedOrdersCount: number;
  grossSales: string;
  totalDiscounts: string;
  totalTax: string;
  totalServiceCharge: string;
  totalRounding: string;
  totalBilled: string;
  totalRefunds: string;
  netRevenue: string;
  taxBreakdown: Array<{ taxLabel: string; taxableAmount: string; taxAmount: string }>;
}

export interface DayEndCloseRecord {
  id: string;
  outletId: string;
  businessDate: string;
  status: BusinessDateStatus;
  cashVariance: string | null;
  closingSummary: Record<string, unknown> | null;
  closedAt: string | null;
  lockedAt: string | null;
  reopenedAt: string | null;
  reopenReason: string | null;
}
