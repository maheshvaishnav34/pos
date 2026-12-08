import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ordersApi, type PosOrderRecord } from '../api/orders.api.js';

export function MergeOrdersDrawer({
  targetOrder,
  candidateOrders,
  onClose,
}: {
  targetOrder: PosOrderRecord | null;
  candidateOrders: PosOrderRecord[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [selectedSourceIds, setSelectedSourceIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedSourceIds([]);
  }, [targetOrder]);

  const eligible = candidateOrders.filter(
    (o) =>
      targetOrder &&
      o.id !== targetOrder.id &&
      o.status !== 'COMPLETED' &&
      o.status !== 'CANCELLED' &&
      o.status !== 'VOIDED',
  );

  const mergeMutation = useMutation({
    mutationFn: () =>
      ordersApi.mergeOrders({
        targetOrderId: targetOrder!.id,
        sourceOrderIds: selectedSourceIds,
      }),
    onSuccess: async (merged) => {
      onClose();
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success(`Merged into ${merged.orderNumber}`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <SideDrawer
      open={Boolean(targetOrder)}
      onOpenChange={(o) => !o && onClose()}
      title={`Merge Into ${targetOrder?.orderNumber ?? ''}`}
      description="Combine items from other open tickets into this primary bill."
      isBusy={mergeMutation.isPending}
    >
      {targetOrder ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mergeMutation.mutate();
          }}
          className="space-y-4"
        >
          {eligible.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--ink-muted)]">
              No other open orders available to merge.
            </p>
          ) : (
            <div className="space-y-2">
              {eligible.map((ord) => {
                const checked = selectedSourceIds.includes(ord.id);
                return (
                  <label
                    key={ord.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] p-2.5 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedSourceIds((prev) =>
                            e.target.checked
                              ? [...prev, ord.id]
                              : prev.filter((id) => id !== ord.id),
                          )
                        }
                        className="size-4 accent-[var(--brand-primary)]"
                      />
                      <span>
                        <strong className="font-mono">{ord.orderNumber}</strong> •{' '}
                        {ord.guestName ?? ord.orderType}
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(ord.totalAmount)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={selectedSourceIds.length === 0 || mergeMutation.isPending}
            >
              {mergeMutation.isPending
                ? 'Merging...'
                : `Merge ${selectedSourceIds.length} Order(s)`}
            </Button>
          </div>
        </form>
      ) : null}
    </SideDrawer>
  );
}
