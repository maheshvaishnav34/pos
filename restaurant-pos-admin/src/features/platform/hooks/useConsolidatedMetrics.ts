import { queryKeys } from '@/lib/query-keys.js';
import { useQueries } from '@tanstack/react-query';
import { consolidatedApi } from '../api/consolidated.api.js';
import type {
  ConsolidatedInventoryReport,
  ConsolidatedOrdersReport,
  ConsolidatedOutletComparisonReport,
  ConsolidatedPaymentsReport,
  ConsolidatedSalesReport,
  ConsolidatedStaffReport,
} from '../types/platform.types.js';

export function useConsolidatedMetrics(
  businessId: string | null,
  range: { from?: string; to?: string },
) {
  const results = useQueries({
    queries: [
      {
        queryKey: businessId
          ? queryKeys.consolidated.sales(businessId, range)
          : ['consolidated', 'sales', 'none'],
        queryFn: () => consolidatedApi.getSales(businessId!, range),
        enabled: Boolean(businessId),
      },
      {
        queryKey: businessId
          ? queryKeys.consolidated.orders(businessId, range)
          : ['consolidated', 'orders', 'none'],
        queryFn: () => consolidatedApi.getOrders(businessId!, range),
        enabled: Boolean(businessId),
      },
      {
        queryKey: businessId
          ? queryKeys.consolidated.payments(businessId, range)
          : ['consolidated', 'payments', 'none'],
        queryFn: () => consolidatedApi.getPayments(businessId!, range),
        enabled: Boolean(businessId),
      },
      {
        queryKey: businessId
          ? queryKeys.consolidated.inventory(businessId, {})
          : ['consolidated', 'inventory', 'none'],
        queryFn: () => consolidatedApi.getInventory(businessId!),
        enabled: Boolean(businessId),
      },
      {
        queryKey: businessId
          ? queryKeys.consolidated.staff(businessId, range)
          : ['consolidated', 'staff', 'none'],
        queryFn: () => consolidatedApi.getStaff(businessId!, range),
        enabled: Boolean(businessId),
      },
      {
        queryKey: businessId
          ? queryKeys.consolidated.comparison(businessId, range)
          : ['consolidated', 'comparison', 'none'],
        queryFn: () => consolidatedApi.getOutletComparison(businessId!, range),
        enabled: Boolean(businessId),
      },
    ],
  });

  const [salesQ, ordersQ, paymentsQ, inventoryQ, staffQ, comparisonQ] = results;

  return {
    sales: salesQ.data as ConsolidatedSalesReport | undefined,
    orders: ordersQ.data as ConsolidatedOrdersReport | undefined,
    payments: paymentsQ.data as ConsolidatedPaymentsReport | undefined,
    inventory: inventoryQ.data as ConsolidatedInventoryReport | undefined,
    staff: staffQ.data as ConsolidatedStaffReport | undefined,
    comparison: comparisonQ.data as ConsolidatedOutletComparisonReport | undefined,
    isLoading: results.some((q) => q.isLoading),
    isFetching: results.some((q) => q.isFetching),
    refetchAll: () => Promise.all(results.map((q) => q.refetch())),
  };
}
