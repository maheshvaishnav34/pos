import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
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
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { grnApi } from '../api/grn.api.js';
import { purchaseOrdersApi } from '../api/purchase-orders.api.js';
import { GrnReceivingForm } from '../components/GrnReceivingForm.js';
import type { GrnRecord, PurchaseOrderRecord } from '../types/inventory.types.js';

export function GrnPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.GRN_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [selectedPoDetail, setSelectedPoDetail] = useState<PurchaseOrderRecord | null>(null);

  const grnQuery = useQuery({
    queryKey: outletId ? queryKeys.inventory.grns(outletId, { page }) : ['inventory', 'grn'],
    queryFn: () => grnApi.list(outletId!, { page, limit: 20 }),
    enabled: Boolean(outletId),
  });

  const approvedPosQuery = useQuery({
    queryKey: outletId
      ? queryKeys.inventory.purchaseOrders(outletId, { status: 'APPROVED' })
      : ['po', 'approved'],
    queryFn: () => purchaseOrdersApi.list(outletId!, { status: 'APPROVED', limit: 50 }),
    enabled: Boolean(outletId && createOpen),
  });

  const createGrnMutation = useMutation({
    mutationFn: (payload: Parameters<typeof grnApi.create>[1]) => grnApi.create(outletId!, payload),
    onSuccess: async () => {
      setCreateOpen(false);
      setSelectedPoDetail(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('GRN draft recorded — click Confirm to update outlet stock');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) => grnApi.confirm(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('GRN confirmed & outlet stock ledger incremented!');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<GrnRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'grnNumber',
        header: 'GRN #',
        cell: ({ row }) => <span className="font-mono font-bold">{row.original.grnNumber}</span>,
      },
      {
        id: 'po',
        header: 'PO #',
        cell: ({ row }) =>
          row.original.purchaseOrder?.poNumber ?? row.original.purchaseOrderId.slice(0, 8),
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
        cell: ({ row }) =>
          canManage && row.original.status === 'DRAFT' ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={confirmMutation.isPending}
                onClick={() => confirmMutation.mutate(row.original.id)}
              >
                <Check className="size-3.5" aria-hidden="true" />
                Confirm & Stock In
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage, confirmMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Goods Received Notes (GRN)" description="Receive approved POs." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Goods Received Notes" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Goods Received Notes (GRN)"
        description="Receive stock against approved purchase orders with batch numbers and quality verification."
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setSelectedPoId('');
                setSelectedPoDetail(null);
                setCreateOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Receive Against PO
            </Button>
          ) : null
        }
      />

      <DataTable
        caption="Goods received notes"
        columns={columns}
        data={grnQuery.data?.items ?? []}
        meta={grnQuery.data?.meta}
        isLoading={grnQuery.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Receive Goods (GRN)"
        size="lg"
        isBusy={createGrnMutation.isPending}
      >
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium">Approved Purchase Order *</label>
            <Select
              value={selectedPoId}
              onValueChange={async (id) => {
                setSelectedPoId(id);
                const poDetail = await purchaseOrdersApi.getById(outletId, id);
                setSelectedPoDetail(poDetail);
              }}
            >
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Choose approved PO..." />
              </SelectTrigger>
              <SelectContent>
                {(approvedPosQuery.data?.items ?? []).map((po) => (
                  <SelectItem key={po.id} value={po.id}>
                    {po.poNumber} — {po.supplier?.name ?? 'Supplier'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedPoDetail ? (
            <GrnReceivingForm
              po={selectedPoDetail}
              isPending={createGrnMutation.isPending}
              onCancel={() => setCreateOpen(false)}
              onSubmit={(payload) => createGrnMutation.mutate(payload)}
            />
          ) : (
            <p className="text-xs text-[var(--ink-muted)]">
              Select an APPROVED purchase order to populate expected items.
            </p>
          )}
        </div>
      </SideDrawer>
    </div>
  );
}
