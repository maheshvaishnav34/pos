import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { CheckSquare, Plus, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ingredientsApi } from '../api/ingredients.api.js';
import { purchaseOrdersApi } from '../api/purchase-orders.api.js';
import { suppliersApi } from '../api/suppliers.api.js';
import { PoApprovalDialog } from '../components/PoApprovalDialog.js';
import type { IngredientUnit, PurchaseOrderRecord } from '../types/inventory.types.js';

const ALL = '__ALL__';

export function PurchaseOrdersPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.PURCHASE_ORDERS_MANAGE);
  const canApprove = hasPermission(user, PERMISSIONS.PURCHASE_ORDERS_APPROVE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState(ALL);
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<PurchaseOrderRecord | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [ingredientId, setIngredientId] = useState('');
  const [orderedQty, setOrderedQty] = useState('10');
  const [unitCost, setUnitCost] = useState('100');
  const [notes, setNotes] = useState('');

  const poQuery = useQuery({
    queryKey: outletId
      ? queryKeys.inventory.purchaseOrders(outletId, { page, status: statusFilter })
      : ['inventory', 'po', 'none'],
    queryFn: () =>
      purchaseOrdersApi.list(outletId!, {
        page,
        limit: 20,
        status: statusFilter === ALL ? undefined : statusFilter,
      }),
    enabled: Boolean(outletId),
  });

  const suppliersQuery = useQuery({
    queryKey: businessId
      ? queryKeys.inventory.suppliers(businessId, { limit: 100 })
      : ['sup', 'none'],
    queryFn: () => suppliersApi.list(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && createOpen),
  });

  const ingredientsQuery = useQuery({
    queryKey: businessId
      ? queryKeys.inventory.ingredients(businessId, { limit: 100 })
      : ['ing', 'none'],
    queryFn: () => ingredientsApi.listIngredients(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && createOpen),
  });

  const createMutation = useMutation({
    mutationFn: () => {
      const ing = (ingredientsQuery.data?.items ?? []).find((i) => i.id === ingredientId);
      return purchaseOrdersApi.create(outletId!, {
        supplierId,
        notes: notes.trim() || undefined,
        items: [
          {
            ingredientId,
            orderedQty: Number.parseFloat(orderedQty) || 1,
            unit: (ing?.unit ?? 'KG') as IngredientUnit,
            unitCost: Number.parseFloat(unitCost) || 0,
          },
        ],
      });
    },
    onSuccess: async () => {
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Purchase Order created in DRAFT');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const submitMutation = useMutation({
    mutationFn: (id: string) => purchaseOrdersApi.submit(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('PO submitted for approval');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => purchaseOrdersApi.approve(id),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Purchase Order approved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      purchaseOrdersApi.cancel(id, reason),
    onSuccess: async () => {
      setReviewTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.warning('Purchase Order cancelled');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<PurchaseOrderRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'poNumber',
        header: 'PO #',
        cell: ({ row }) => <span className="font-mono font-bold">{row.original.poNumber}</span>,
      },
      {
        id: 'supplier',
        header: 'Supplier',
        cell: ({ row }) => row.original.supplier?.name ?? row.original.supplierId.slice(0, 8),
      },
      {
        id: 'total',
        header: 'Total Value',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.totalAmount)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'createdAt',
        header: 'Created',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => {
          const po = row.original;
          return (
            <div className="flex justify-end gap-1">
              {canManage && po.status === 'DRAFT' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => submitMutation.mutate(po.id)}
                >
                  <Send className="size-3.5" aria-hidden="true" />
                  Submit
                </Button>
              ) : null}
              {canApprove && po.status === 'SUBMITTED' ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={async () => {
                    const detail = await purchaseOrdersApi.getById(outletId!, po.id);
                    setReviewTarget(detail);
                  }}
                >
                  <CheckSquare className="size-3.5" aria-hidden="true" />
                  Review
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [canManage, canApprove, submitMutation, outletId],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Purchase Orders" description="Outlet procurement workflow." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Purchase Orders" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Orders"
        description="Raise vendor purchase orders, route for manager approval, and track receipts."
        actions={
          <div className="flex items-center gap-2">
            <div className="w-44">
              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All Statuses</SelectItem>
                  <SelectItem value="DRAFT">Draft</SelectItem>
                  <SelectItem value="SUBMITTED">Submitted</SelectItem>
                  <SelectItem value="APPROVED">Approved</SelectItem>
                  <SelectItem value="RECEIVED">Received</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {canManage ? (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                New PO
              </Button>
            ) : null}
          </div>
        }
      />

      <DataTable
        caption="Outlet purchase orders"
        columns={columns}
        data={poQuery.data?.items ?? []}
        meta={poQuery.data?.meta}
        isLoading={poQuery.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Purchase Order"
        size="md"
        isBusy={createMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium">Supplier *</label>
            <Select value={supplierId} onValueChange={setSupplierId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select supplier" />
              </SelectTrigger>
              <SelectContent>
                {(suppliersQuery.data?.items ?? []).map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium">Ingredient *</label>
            <Select value={ingredientId} onValueChange={setIngredientId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Select ingredient" />
              </SelectTrigger>
              <SelectContent>
                {(ingredientsQuery.data?.items ?? []).map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name} ({i.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Ordered Qty *</label>
              <Input
                type="number"
                step="0.01"
                value={orderedQty}
                onChange={(e) => setOrderedQty(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Unit Cost (INR) *</label>
              <Input
                type="number"
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">Notes</label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!supplierId || !ingredientId || createMutation.isPending}
            >
              Create PO
            </Button>
          </div>
        </form>
      </SideDrawer>

      <PoApprovalDialog
        po={reviewTarget}
        open={Boolean(reviewTarget)}
        onOpenChange={(o) => !o && setReviewTarget(null)}
        isBusy={approveMutation.isPending || cancelMutation.isPending}
        onApprove={() => reviewTarget && approveMutation.mutate(reviewTarget.id)}
        onCancelPo={(reason) =>
          reviewTarget && cancelMutation.mutate({ id: reviewTarget.id, reason })
        }
      />
    </div>
  );
}
