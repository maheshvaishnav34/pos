import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { parseApiError } from '@/lib/api-error.js';
import { addDecimal, formatCurrency, toDecimalString } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GitMerge } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { customersApi } from '../api/customers.api.js';

export function CustomerMergeDialog({
  open,
  onOpenChange,
  businessId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessId: string;
}) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [primaryId, setPrimaryId] = useState('');
  const [duplicateId, setDuplicateId] = useState('');

  const listQuery = useQuery({
    queryKey: queryKeys.crm.customers(businessId, { search, mergeModal: true }),
    queryFn: () => customersApi.list(businessId, { search: search || undefined, limit: 50 }),
    enabled: Boolean(businessId && open),
  });

  const customers = useMemo(() => listQuery.data?.items ?? [], [listQuery.data?.items]);
  const primary = customers.find((c) => c.id === primaryId);
  const duplicate = customers.find((c) => c.id === duplicateId);

  const mergeMutation = useMutation({
    mutationFn: () =>
      customersApi.mergeCustomers(businessId, {
        primaryCustomerId: primaryId,
        duplicateCustomerId: duplicateId,
      }),
    onSuccess: async () => {
      setPrimaryId('');
      setDuplicateId('');
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Duplicate customer profiles merged successfully');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const combinedSpend =
    primary && duplicate
      ? toDecimalString(addDecimal(primary.totalSpend ?? '0', duplicate.totalSpend ?? '0'))
      : null;

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Merge Duplicate Customer Profiles"
      description="Combine visits, lifetime spend, orders, and loyalty points into one primary profile."
      size="lg"
      isBusy={mergeMutation.isPending}
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="merge-search" className="block text-xs font-semibold">
            Filter Customers
          </label>
          <Input
            id="merge-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or phone..."
            className="mt-1"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="merge-primary" className="block text-xs font-semibold">
              Primary Profile (Kept) *
            </label>
            <select
              id="merge-primary"
              value={primaryId}
              onChange={(e) => setPrimaryId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select primary customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id} disabled={c.id === duplicateId}>
                  {c.name} ({c.phone}) • {c.loyaltyPoints} pts
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="merge-dup" className="block text-xs font-semibold">
              Duplicate Profile (Merged & Archived) *
            </label>
            <select
              id="merge-dup"
              value={duplicateId}
              onChange={(e) => setDuplicateId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select duplicate customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id} disabled={c.id === primaryId}>
                  {c.name} ({c.phone}) • {c.loyaltyPoints} pts
                </option>
              ))}
            </select>
          </div>
        </div>

        {primary && duplicate ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs dark:border-amber-900 dark:bg-amber-950/30">
            <p className="font-bold text-[var(--ink-primary)]">Combined Profile Preview</p>
            <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
              <div>
                <p className="text-[var(--ink-muted)]">Visits</p>
                <p className="text-sm font-bold">
                  {(primary.totalVisits ?? 0) + (duplicate.totalVisits ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Lifetime Spend</p>
                <p className="text-sm font-bold">{formatCurrency(combinedSpend ?? '0')}</p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Loyalty Points</p>
                <p className="text-sm font-bold">
                  {(primary.loyaltyPoints ?? 0) + (duplicate.loyaltyPoints ?? 0)}
                </p>
              </div>
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={
              !primaryId || !duplicateId || primaryId === duplicateId || mergeMutation.isPending
            }
            onClick={() => mergeMutation.mutate()}
          >
            <GitMerge className="size-4" aria-hidden="true" />
            {mergeMutation.isPending ? 'Merging...' : 'Merge Profiles'}
          </Button>
        </div>
      </div>
    </SideDrawer>
  );
}
