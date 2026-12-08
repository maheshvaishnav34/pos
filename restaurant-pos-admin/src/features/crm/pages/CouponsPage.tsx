import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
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
import { formatCurrency, toDecimalString } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { couponsApi } from '../api/coupons.api.js';
import { CouponValidatorForm } from '../components/CouponValidatorForm.js';
import type { CouponRecord, CouponType } from '../types/crm.types.js';

export function CouponsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.COUPONS_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CouponRecord | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [couponType, setCouponType] = useState<CouponType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15.00');
  const [minOrder, setMinOrder] = useState('250.00');
  const [validFrom, setValidFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [validTo, setValidTo] = useState('2027-12-31');

  const query = useQuery({
    queryKey: businessId ? queryKeys.crm.coupons(businessId, { page }) : ['crm', 'coupons'],
    queryFn: () => couponsApi.list(businessId!, { page, limit: 20 }),
    enabled: Boolean(businessId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      couponsApi.create(businessId!, {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        couponType,
        discountValue: toDecimalString(discountValue),
        minimumOrderAmount: minOrder.trim() ? toDecimalString(minOrder) : undefined,
        validFrom: `${validFrom}T00:00:00.000Z`,
        validTo: `${validTo}T23:59:59.999Z`,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.coupons(businessId!, {}) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Promotional coupon created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => couponsApi.remove(businessId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Coupon deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<CouponRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Code',
        cell: ({ row }) => (
          <div>
            <code className="rounded bg-[var(--brand-primary-soft)] px-2 py-0.5 text-xs font-bold text-[var(--brand-primary)]">
              {row.original.code}
            </code>
            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">{row.original.name}</p>
          </div>
        ),
      },
      {
        id: 'value',
        header: 'Discount',
        cell: ({ row }) =>
          row.original.couponType === 'PERCENTAGE'
            ? `${row.original.discountValue}%`
            : formatCurrency(row.original.discountValue),
      },
      {
        id: 'usage',
        header: 'Usage',
        cell: ({ row }) => (
          <span className="tabular-nums">
            {row.original.usageCount} / {row.original.usageLimit ?? '∞'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManage ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                onClick={() => setDeleteTarget(row.original)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Coupons & Promotions" description="Manage promo codes and rules." />
        <TenantScopeRequiredNotice scope="business" moduleName="Coupons" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupons & Promotions"
        description="Configure discount rules, minimum order checks, and validate promo eligibility live."
        actions={
          canManage ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Coupon
            </Button>
          ) : null
        }
      />

      <CouponValidatorForm businessId={businessId} />

      <DataTable
        caption="Promotional coupons"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Create Promotional Coupon"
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Promo Code *</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                placeholder="WELCOME20"
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Type *</label>
              <Select value={couponType} onValueChange={(v) => setCouponType(v as CouponType)}>
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PERCENTAGE">Percentage (%)</SelectItem>
                  <SelectItem value="FLAT_AMOUNT">Flat Amount (INR)</SelectItem>
                  <SelectItem value="FREE_ITEM">Free Item</SelectItem>
                  <SelectItem value="BUY_X_GET_Y">Buy X Get Y</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">Campaign Title *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="Weekend Special"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Discount Value *</label>
              <Input
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Min Order (INR)</label>
              <Input
                value={minOrder}
                onChange={(e) => setMinOrder(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Valid From *</label>
              <Input
                type="date"
                value={validFrom}
                onChange={(e) => setValidFrom(e.target.value)}
                required
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Valid Until *</label>
              <Input
                type="date"
                value={validTo}
                onChange={(e) => setValidTo(e.target.value)}
                required
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Create Coupon
            </Button>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Coupon?"
        description={`Remove promo code "${deleteTarget?.code ?? ''}"?`}
        variant="destructive"
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
