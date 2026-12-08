import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useShiftStore } from '@/stores/shift.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { shiftsApi } from '../api/shifts.api.js';

export function useShiftSession(outletId: string | null) {
  const queryClient = useQueryClient();
  const activeShift = useShiftStore((s) => s.activeShift);
  const setShift = useShiftStore((s) => s.setShift);
  const clearShift = useShiftStore((s) => s.clearShift);

  const shiftQuery = useQuery({
    queryKey: outletId ? queryKeys.payments.currentShift(outletId) : ['payments', 'shift', 'none'],
    queryFn: () => shiftsApi.getCurrentShift(outletId!),
    enabled: Boolean(outletId),
  });

  useEffect(() => {
    if (!outletId) {
      clearShift();
      return;
    }
    if (shiftQuery.data) {
      setShift(shiftQuery.data);
    } else if (shiftQuery.isFetched && shiftQuery.data === null) {
      clearShift();
    }
  }, [outletId, shiftQuery.data, shiftQuery.isFetched, setShift, clearShift]);

  const openMutation = useMutation({
    mutationFn: (payload: { openingBalance: string; denominations?: Record<string, unknown> }) =>
      shiftsApi.openShift(outletId!, payload),
    onSuccess: async (shift) => {
      setShift(shift);
      await queryClient.invalidateQueries({ queryKey: queryKeys.payments.currentShift(outletId!) });
      toast.success('Cashier shift opened');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const closeMutation = useMutation({
    mutationFn: (payload: {
      closingBalance: string;
      varianceReason?: string;
      denominations?: Record<string, unknown>;
    }) => shiftsApi.closeShift(outletId!, { ...payload, shiftId: activeShift?.id }),
    onSuccess: async () => {
      clearShift();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.currentShift(outletId!) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.payments.all }),
      ]);
      toast.success('Cashier shift closed and reconciled');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return {
    activeShift:
      activeShift && activeShift.outletId === outletId && activeShift.status === 'OPEN'
        ? activeShift
        : null,
    isLoading: shiftQuery.isLoading,
    openShift: openMutation.mutate,
    isOpening: openMutation.isPending,
    closeShift: closeMutation.mutate,
    isClosing: closeMutation.isPending,
  };
}
