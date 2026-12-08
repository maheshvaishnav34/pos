import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { PaginatedResult } from '@/types/api.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

interface ExpenseCategoryRecord {
  id: string;
  name: string;
  code: string;
}

interface ExpenseRecord {
  id: string;
  amount: string;
  paymentMethod: string;
  vendorName?: string | null;
  notes?: string | null;
  incurredAt: string;
  status: string;
  category?: { name: string };
}

export function ExpensesPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catCode, setCatCode] = useState('');

  const [expOpen, setExpOpen] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [notes, setNotes] = useState('');

  const catsQuery = useQuery({
    queryKey: businessId ? queryKeys.expenses.categories(businessId) : ['expenses', 'cats'],
    queryFn: () => apiGet<ExpenseCategoryRecord[]>(`/businesses/${businessId}/expense-categories`),
    enabled: Boolean(businessId),
  });

  const expQuery = useQuery({
    queryKey: outletId ? queryKeys.expenses.list(outletId, { page }) : ['expenses', 'list'],
    queryFn: () =>
      apiGet<PaginatedResult<ExpenseRecord>>(`/outlets/${outletId}/expenses`, {
        params: { page, limit: 20 },
      }),
    enabled: Boolean(outletId),
  });

  const createCatMutation = useMutation({
    mutationFn: () =>
      apiPost(`/businesses/${businessId}/expense-categories`, {
        name: catName.trim(),
        code: catCode.trim().toUpperCase(),
      }),
    onSuccess: async () => {
      setCatOpen(false);
      setCatName('');
      setCatCode('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all });
      toast.success('Expense category created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createExpMutation = useMutation({
    mutationFn: () =>
      apiPost(`/outlets/${outletId}/expenses`, {
        categoryId,
        amount: amount.trim(),
        vendorName: vendorName.trim() || undefined,
        notes: notes.trim() || undefined,
      }),
    onSuccess: async () => {
      setExpOpen(false);
      setAmount('');
      setVendorName('');
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all });
      toast.success('Expense recorded');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const decideMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      apiPatch(`/expenses/${id}/${action}`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses.all });
      toast.success('Expense status updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<ExpenseRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'cat',
        header: 'Category / Vendor',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.category?.name ?? 'Expense'}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {row.original.vendorName ?? 'Petty Cash'} • {row.original.notes ?? ''}
            </p>
          </div>
        ),
      },
      {
        id: 'amt',
        header: 'Amount',
        cell: ({ row }) => (
          <span className="font-bold tabular-nums">{formatCurrency(row.original.amount)}</span>
        ),
      },
      {
        id: 'date',
        header: 'Incurred At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.incurredAt)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          row.original.status === 'PENDING' ? (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => decideMutation.mutate({ id: row.original.id, action: 'approve' })}
              >
                <Check className="size-4 text-emerald-600" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                onClick={() => decideMutation.mutate({ id: row.original.id, action: 'reject' })}
              >
                <X className="size-4 text-rose-600" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [decideMutation],
  );

  if (!outletId || !businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Expenses & Petty Cash"
          description="Operational expenses and approvals."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Expenses" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expenses & Petty Cash"
        description="Track outlet petty cash, utility bills, vendor payouts, and manager approvals."
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setCatOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Category
            </Button>
            <Button
              type="button"
              onClick={() => {
                setCategoryId(catsQuery.data?.[0]?.id ?? '');
                setExpOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Record Expense
            </Button>
          </div>
        }
      />

      <DataTable
        caption="Outlet expenses"
        columns={columns}
        data={expQuery.data?.items ?? []}
        meta={expQuery.data?.meta}
        isLoading={expQuery.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer open={catOpen} onOpenChange={setCatOpen} title="Add Expense Category">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCatMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="Gas & Utilities / Petty Cash"
          />
          <Input
            required
            value={catCode}
            onChange={(e) => setCatCode(e.target.value)}
            placeholder="UTILITIES"
            className="uppercase"
          />
          <Button type="submit" disabled={createCatMutation.isPending}>
            Save Category
          </Button>
        </form>
      </SideDrawer>

      <SideDrawer open={expOpen} onOpenChange={setExpOpen} title="Record Outlet Expense">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createExpMutation.mutate();
          }}
          className="space-y-4"
        >
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="">Select category...</option>
            {(catsQuery.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Input
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (INR)"
            className="tabular-nums"
          />
          <Input
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="Vendor / Payee"
          />
          <Input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes / Bill reference"
          />
          <Button type="submit" disabled={createExpMutation.isPending}>
            Submit Expense
          </Button>
        </form>
      </SideDrawer>
    </div>
  );
}
