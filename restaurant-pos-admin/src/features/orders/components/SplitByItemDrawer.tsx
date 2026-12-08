import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ordersApi, type PosOrderRecord } from '../api/orders.api.js';

export function SplitByItemDrawer({
  order,
  onClose,
}: {
  order: PosOrderRecord | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'ITEMS' | 'AMOUNT'>('ITEMS');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [splitAmount, setSplitAmount] = useState('');

  useEffect(() => {
    setSelectedItemIds([]);
    setSplitAmount('');
    setMode(order?.items?.length && order.items.length > 1 ? 'ITEMS' : 'AMOUNT');
  }, [order]);

  const splitMutation = useMutation({
    mutationFn: () =>
      ordersApi.splitOrder(order!.id, {
        mode,
        ...(mode === 'ITEMS' ? { itemIds: selectedItemIds } : { splitAmount: splitAmount.trim() }),
      }),
    onSuccess: async (res) => {
      onClose();
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success(`Split into child order ${res.splitOrder.orderNumber}`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const items = order?.items ?? [];

  return (
    <SideDrawer
      open={Boolean(order)}
      onOpenChange={(o) => !o && onClose()}
      title={`Split Bill: ${order?.orderNumber ?? ''}`}
      description="Split by selecting specific items or by entering an exact amount."
      isBusy={splitMutation.isPending}
    >
      {order ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            splitMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={mode === 'ITEMS' ? 'default' : 'outline'}
              disabled={items.length < 2}
              onClick={() => setMode('ITEMS')}
            >
              Split by Items
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'AMOUNT' ? 'default' : 'outline'}
              onClick={() => setMode('AMOUNT')}
            >
              Split by Amount
            </Button>
          </div>

          <p className="text-xs text-[var(--ink-muted)]">
            Order Balance Due:{' '}
            <strong className="text-[var(--ink-primary)]">
              {formatCurrency(order.balanceDue)}
            </strong>
          </p>

          {mode === 'ITEMS' ? (
            <div className="space-y-2">
              {items.map((item) => {
                const checked = selectedItemIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] p-2.5 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedItemIds((prev) =>
                            e.target.checked
                              ? [...prev, item.id]
                              : prev.filter((id) => id !== item.id),
                          )
                        }
                        className="size-4 accent-[var(--brand-primary)]"
                      />
                      <span className="font-semibold">
                        {item.quantity}x {item.name}
                      </span>
                    </span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(item.lineTotal)}
                    </span>
                  </label>
                );
              })}
              <p className="text-[11px] text-[var(--ink-muted)]">
                Select at least 1 item (and leave at least 1 item on the original bill).
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor="split-amt" className="block text-sm font-medium">
                Split Amount (INR) *
              </label>
              <Input
                id="split-amt"
                required
                inputMode="decimal"
                value={splitAmount}
                onChange={(e) => setSplitAmount(e.target.value)}
                placeholder="250.00"
                className="mt-1 tabular-nums"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                splitMutation.isPending ||
                (mode === 'ITEMS'
                  ? selectedItemIds.length === 0 || selectedItemIds.length >= items.length
                  : !splitAmount.trim())
              }
            >
              {splitMutation.isPending ? 'Splitting...' : 'Create Split Bill'}
            </Button>
          </div>
        </form>
      ) : null}
    </SideDrawer>
  );
}
