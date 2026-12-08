import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { dayEndApi } from '../api/day-end.api.js';

export function useDayEndState(outletId: string | null) {
  const queryClient = useQueryClient();

  const currentQuery = useQuery({
    queryKey: outletId ? queryKeys.reports.dayEndCurrent(outletId) : ['day-end', 'none'],
    queryFn: () => dayEndApi.getCurrent(outletId!),
    enabled: Boolean(outletId),
    refetchInterval: 30_000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.reports.all });

  const closeMutation = useMutation({
    mutationFn: (payload: { cashVariance?: string; notes?: string } = {}) =>
      dayEndApi.closeDay(outletId!, {
        businessDate: currentQuery.data?.businessDate,
        ...payload,
      }),
    onSuccess: async () => {
      await invalidate();
      toast.success('Business day closed cleanly');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const lockMutation = useMutation({
    mutationFn: () => dayEndApi.lockDay(outletId!, currentQuery.data?.businessDate),
    onSuccess: async () => {
      await invalidate();
      toast.success('Business day locked');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const reopenMutation = useMutation({
    mutationFn: (reason: string) =>
      dayEndApi.reopenDay(outletId!, reason, currentQuery.data?.businessDate),
    onSuccess: async () => {
      await invalidate();
      toast.warning('Business day reopened for corrections');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return {
    dayEnd: currentQuery.data ?? null,
    isLoading: currentQuery.isLoading,
    closeDay: closeMutation.mutate,
    lockDay: lockMutation.mutate,
    reopenDay: reopenMutation.mutate,
    isMutating: closeMutation.isPending || lockMutation.isPending || reopenMutation.isPending,
  };
}
