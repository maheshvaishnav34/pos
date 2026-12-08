import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ingredientsApi } from '../api/ingredients.api.js';

export function useInventoryAlerts(outletId: string | null) {
  const queryClient = useQueryClient();

  const alertsQuery = useQuery({
    queryKey: outletId ? queryKeys.inventory.alerts(outletId) : ['inventory', 'alerts', 'none'],
    queryFn: () => ingredientsApi.listStockAlerts(outletId!),
    enabled: Boolean(outletId),
    refetchInterval: 60_000,
  });

  const acknowledgeMutation = useMutation({
    mutationFn: ({ alertId, notes }: { alertId: string; notes?: string }) =>
      ingredientsApi.acknowledgeAlert(alertId, notes),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Stock alert acknowledged');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const alerts = alertsQuery.data ?? [];
  return {
    alerts,
    unacknowledgedCount: alerts.filter((a) => !a.isAcknowledged).length,
    isLoading: alertsQuery.isLoading,
    acknowledgeAlert: acknowledgeMutation.mutate,
    isAcknowledging: acknowledgeMutation.isPending,
  };
}
