import { apiGet, apiPost } from '@/lib/api-client.js';
import type { ExportJobRecord } from '@/lib/export-poller.js';
import type {
  CashVarianceReport,
  CategorySalesRow,
  CustomerNewVsRepeatReport,
  FinanceSummaryReport,
  HourlySalesReport,
  InventoryStockStatusReport,
  LoyaltyLiabilityReport,
  MenuFoodCostReport,
  PaymentByMethodReport,
  PaymentSummaryReport,
  ReportExportFormat,
  SalesSummaryReport,
  StaffShiftSummaryReport,
} from '../types/reports.types.js';

export const reportsApi = {
  getSalesSummary: (outletId: string, from: string, to: string) =>
    apiGet<SalesSummaryReport>(`/outlets/${outletId}/reports/sales/summary`, {
      params: { from, to },
    }),

  getSalesHourly: (outletId: string, date: string) =>
    apiGet<HourlySalesReport>(`/outlets/${outletId}/reports/sales/hourly`, {
      params: { date },
    }),

  getSalesByCategory: (outletId: string, from: string, to: string) =>
    apiGet<{ categories: CategorySalesRow[] }>(`/outlets/${outletId}/reports/sales/by-category`, {
      params: { from, to },
    }),

  getPaymentSummary: (outletId: string, from: string, to: string) =>
    apiGet<PaymentSummaryReport>(`/outlets/${outletId}/reports/payments/summary`, {
      params: { from, to },
    }),

  getPaymentByMethod: (outletId: string, from: string, to: string) =>
    apiGet<PaymentByMethodReport>(`/outlets/${outletId}/reports/payments/by-method`, {
      params: { from, to },
    }),

  getCashVariance: (outletId: string, from: string, to: string) =>
    apiGet<CashVarianceReport>(`/outlets/${outletId}/reports/payments/cash-variance`, {
      params: { from, to },
    }),

  getInventoryStockStatus: (outletId: string) =>
    apiGet<InventoryStockStatusReport>(`/outlets/${outletId}/reports/inventory/stock-status`),

  getMenuTopItems: (outletId: string, from: string, to: string, limit = 15) =>
    apiGet<{
      items: Array<{ menuItemId: string; name: string; quantitySold: number; revenue: string }>;
    }>(`/outlets/${outletId}/reports/menu/top-items`, { params: { from, to, limit } }),

  getMenuFoodCost: (outletId: string, from: string, to: string) =>
    apiGet<MenuFoodCostReport>(`/outlets/${outletId}/reports/menu/food-cost`, {
      params: { from, to },
    }),

  getCustomerNewVsRepeat: (outletId: string, from: string, to: string) =>
    apiGet<CustomerNewVsRepeatReport>(`/outlets/${outletId}/reports/customers/new-vs-repeat`, {
      params: { from, to },
    }),

  getCustomerLoyaltyLiability: (outletId: string) =>
    apiGet<LoyaltyLiabilityReport>(`/outlets/${outletId}/reports/customers/loyalty-liability`),

  getStaffShiftSummary: (outletId: string, from: string, to: string) =>
    apiGet<StaffShiftSummaryReport>(`/outlets/${outletId}/reports/staff/shift-summary`, {
      params: { from, to },
    }),

  getAuditLog: (outletId: string, from: string, to: string) =>
    apiGet<{
      count: number;
      items: Array<{ id: string; action: string; targetType: string; createdAt: string }>;
    }>(`/outlets/${outletId}/reports/staff/audit-log`, { params: { from, to } }),

  getFinanceSummary: (outletId: string, from: string, to: string) =>
    apiGet<FinanceSummaryReport>(`/outlets/${outletId}/reports/finance/summary`, {
      params: { from, to },
    }),

  requestExport: (
    outletId: string,
    payload: {
      reportType: string;
      parameters: Record<string, unknown>;
      format: ReportExportFormat;
    },
  ) => apiPost<ExportJobRecord>(`/outlets/${outletId}/reports/export`, payload),

  getExportJob: (id: string) => apiGet<ExportJobRecord>(`/reports/exports/${id}`),
};
