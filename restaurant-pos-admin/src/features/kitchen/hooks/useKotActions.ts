import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { type KotStatus, useKitchenStore } from '@/stores/kitchen.store.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { kitchenApi } from '../api/kitchen.api.js';

export function getNextKotAction(
  status: KotStatus,
): { label: string; action: 'accept' | 'prepare' | 'ready' | 'bump' } | null {
  switch (status) {
    case 'PENDING':
    case 'SENT':
      return { label: 'Accept KOT', action: 'accept' };
    case 'ACCEPTED':
      return { label: 'Start Preparing', action: 'prepare' };
    case 'PREPARING':
      return { label: 'Mark Ready', action: 'ready' };
    case 'READY':
      return { label: 'Bump Ticket', action: 'bump' };
    default:
      return null;
  }
}

export function useKotActions(outletId: string | null) {
  const queryClient = useQueryClient();

  const advanceMutation = useMutation({
    mutationFn: async ({ kotId, currentStatus }: { kotId: string; currentStatus: KotStatus }) => {
      const next = getNextKotAction(currentStatus);
      if (!next) {
        throw new Error(`No next transition from ${currentStatus}`);
      }
      if (next.action === 'accept') return kitchenApi.acceptKot(kotId);
      if (next.action === 'prepare') return kitchenApi.prepareKot(kotId);
      if (next.action === 'ready') return kitchenApi.readyKot(kotId);
      return kitchenApi.bumpKot(kotId);
    },
    onSuccess: (updated) => {
      useKitchenStore.getState().updateKot(updated.id, updated);
      if (outletId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.kds(outletId) });
      }
      toast.success(`KOT ${updated.kotNumber} → ${updated.status}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ kotId, reason }: { kotId: string; reason: string }) =>
      kitchenApi.rejectKot(kotId, reason),
    onSuccess: (updated) => {
      useKitchenStore.getState().updateKot(updated.id, updated);
      if (outletId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.kds(outletId) });
      }
      toast.warning(`KOT ${updated.kotNumber} rejected`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const refireMutation = useMutation({
    mutationFn: ({ kotId, stationCode }: { kotId: string; stationCode?: string }) =>
      kitchenApi.refireKot(kotId, stationCode ? { stationCode } : {}),
    onSuccess: (refired) => {
      useKitchenStore.getState().addKot(refired);
      if (outletId) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.kds(outletId) });
      }
      toast.success(`Refired KOT ${refired.kotNumber} created`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  return {
    advanceKot: advanceMutation.mutate,
    isAdvancing: advanceMutation.isPending,
    rejectKot: rejectMutation.mutate,
    isRejecting: rejectMutation.isPending,
    refireKot: refireMutation.mutate,
    isRefiring: refireMutation.isPending,
  };
}
