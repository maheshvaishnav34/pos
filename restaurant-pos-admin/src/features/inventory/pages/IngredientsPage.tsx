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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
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
import { ArrowLeftRight, History, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ingredientsApi } from '../api/ingredients.api.js';
import { IngredientAdjustForm } from '../components/IngredientAdjustForm.js';
import { LowStockAlert } from '../components/LowStockAlert.js';
import { StockLevelBadge } from '../components/StockLevelBadge.js';
import { useInventoryAlerts } from '../hooks/useInventoryAlerts.js';
import type {
  IngredientRecord,
  IngredientUnit,
  StockBalanceRecord,
  StockLedgerEntry,
} from '../types/inventory.types.js';

const UNITS: IngredientUnit[] = [
  'KG',
  'GRAM',
  'LITRE',
  'ML',
  'PIECE',
  'DOZEN',
  'PACKET',
  'BOX',
  'BOTTLE',
  'OTHER',
];

export function IngredientsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const canManage = hasPermission(user, PERMISSIONS.INVENTORY_MANAGE);
  const canAdjust = hasPermission(user, PERMISSIONS.INVENTORY_ADJUST);
  const canTransfer = hasPermission(user, PERMISSIONS.INVENTORY_TRANSFER);

  const [page, setPage] = useState(1);
  const [stockPage, setStockPage] = useState(1);
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<IngredientRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IngredientRecord | null>(null);
  const [adjustTarget, setAdjustTarget] = useState<StockBalanceRecord | null>(null);
  const [transferTarget, setTransferTarget] = useState<StockBalanceRecord | null>(null);
  const [transferOutletId, setTransferOutletId] = useState('');
  const [transferQty, setTransferQty] = useState('1');
  const [ledgerIngredientId, setLedgerIngredientId] = useState<string | null>(null);

  const [formName, setFormName] = useState('');
  const [formCode, setFormCode] = useState('');
  const [formUnit, setFormUnit] = useState<IngredientUnit>('KG');
  const [formReorderLevel, setFormReorderLevel] = useState('5');
  const [formStandardCost, setFormStandardCost] = useState('0');

  const { unacknowledgedCount } = useInventoryAlerts(outletId);

  const catalogQuery = useQuery({
    queryKey: businessId
      ? queryKeys.inventory.ingredients(businessId, { page, search })
      : ['inventory', 'ingredients', 'none'],
    queryFn: () => ingredientsApi.listIngredients(businessId!, { page, search, limit: 20 }),
    enabled: Boolean(businessId),
  });

  const stockQuery = useQuery({
    queryKey: outletId
      ? queryKeys.inventory.stock(outletId, { stockPage, search })
      : ['inventory', 'stock', 'none'],
    queryFn: () =>
      ingredientsApi.listOutletStock(outletId!, { page: stockPage, search, limit: 20 }),
    enabled: Boolean(outletId),
  });

  const ledgerQuery = useQuery({
    queryKey:
      outletId && ledgerIngredientId
        ? queryKeys.inventory.ledger(outletId, { ingredientId: ledgerIngredientId })
        : ['inventory', 'ledger', 'none'],
    queryFn: () =>
      ingredientsApi.listLedger(outletId!, { ingredientId: ledgerIngredientId!, limit: 50 }),
    enabled: Boolean(outletId && ledgerIngredientId),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!businessId) throw new Error('Select a business');
      if (editing) {
        return ingredientsApi.updateIngredient(businessId, editing.id, {
          name: formName.trim(),
          unit: formUnit,
          reorderLevel: Number.parseFloat(formReorderLevel) || 0,
          standardCost: Number.parseFloat(formStandardCost) || 0,
        });
      }
      return ingredientsApi.createIngredient(businessId, {
        name: formName.trim(),
        code: formCode.trim().toUpperCase(),
        unit: formUnit,
        reorderLevel: Number.parseFloat(formReorderLevel) || 0,
        standardCost: Number.parseFloat(formStandardCost) || 0,
      });
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success(editing ? 'Ingredient updated' : 'Ingredient created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ingredientsApi.deleteIngredient(businessId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Ingredient deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const adjustMutation = useMutation({
    mutationFn: (payload: Parameters<typeof ingredientsApi.adjustStock>[1]) =>
      ingredientsApi.adjustStock(outletId!, payload),
    onSuccess: async () => {
      setAdjustTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Stock adjusted & ledger updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      ingredientsApi.transferStock(outletId!, {
        ingredientId: transferTarget!.ingredientId,
        destinationOutletId: transferOutletId.trim(),
        qty: Number.parseFloat(transferQty) || 1,
      }),
    onSuccess: async () => {
      setTransferTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Stock transferred between outlets');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const openEditor = (item: IngredientRecord | null) => {
    setEditing(item);
    setFormName(item?.name ?? '');
    setFormCode(item?.code ?? '');
    setFormUnit(item?.unit ?? 'KG');
    setFormReorderLevel(item?.reorderLevel ?? '5');
    setFormStandardCost(item?.standardCost ?? '0');
    setDrawerOpen(true);
  };

  const catalogCols: ColumnDef<IngredientRecord, unknown>[] = useMemo(
    () => [
      { id: 'name', header: 'Ingredient', cell: ({ row }) => <strong>{row.original.name}</strong> },
      {
        id: 'code',
        header: 'Code',
        cell: ({ row }) => (
          <code className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-xs">
            {row.original.code}
          </code>
        ),
      },
      { id: 'unit', header: 'Unit', cell: ({ row }) => row.original.unit },
      {
        id: 'reorder',
        header: 'Reorder Level',
        cell: ({ row }) => <span className="tabular-nums">{row.original.reorderLevel}</span>,
      },
      {
        id: 'cost',
        header: 'Standard Cost',
        cell: ({ row }) => (
          <span className="tabular-nums">{formatCurrency(row.original.standardCost)}</span>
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
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => openEditor(row.original)}
                aria-label={`Edit ${row.original.name}`}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setDeleteTarget(row.original)}
                className="text-[var(--status-danger)]"
                aria-label={`Delete ${row.original.name}`}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage],
  );

  const stockCols: ColumnDef<StockBalanceRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'ingredient',
        header: 'Ingredient',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold">{row.original.ingredient.name}</p>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.ingredient.code}</p>
          </div>
        ),
      },
      {
        id: 'qty',
        header: 'Available Stock',
        cell: ({ row }) => (
          <span className="font-bold tabular-nums">
            {row.original.currentQty} {row.original.ingredient.unit}
          </span>
        ),
      },
      {
        id: 'health',
        header: 'Stock Health',
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <StockLevelBadge
              currentQty={row.original.currentQty}
              reorderLevel={row.original.ingredient.reorderLevel}
            />
            {Number(row.original.currentQty) <= 0 ? (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                Linked Dishes Paused
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'avgCost',
        header: 'Avg Cost',
        cell: ({ row }) => (
          <span className="tabular-nums">{formatCurrency(row.original.avgCost)}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            {canAdjust ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setAdjustTarget(row.original)}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                Adjust
              </Button>
            ) : null}
            {canTransfer ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setTransferTarget(row.original);
                  setTransferOutletId('');
                  setTransferQty('1');
                }}
              >
                <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                Transfer
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setLedgerIngredientId(row.original.ingredientId)}
            >
              <History className="size-3.5" aria-hidden="true" />
              Ledger
            </Button>
          </div>
        ),
      },
    ],
    [canAdjust, canTransfer],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Ingredients & Stock" description="Raw material catalog & live stock." />
        <TenantScopeRequiredNotice scope="business" moduleName="Ingredients & Inventory" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ingredients & Stock"
        description="Manage business ingredient master, live outlet stock balances, adjustments, and transfers."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor(null)}>
              <Plus className="size-4" aria-hidden="true" />
              Add Ingredient
            </Button>
          ) : null
        }
      />

      {outletId ? <LowStockAlert count={unacknowledgedCount} /> : null}

      <div className="max-w-sm">
        <Input
          aria-label="Search ingredients"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
            setStockPage(1);
          }}
          placeholder="Search ingredient name or code..."
        />
      </div>

      <Tabs defaultValue={outletId ? 'outlet-stock' : 'catalog'}>
        <TabsList>
          {outletId ? <TabsTrigger value="outlet-stock">Outlet Stock Balances</TabsTrigger> : null}
          <TabsTrigger value="catalog">Business Master Catalog</TabsTrigger>
        </TabsList>

        {outletId ? (
          <TabsContent value="outlet-stock" className="mt-4">
            <DataTable
              caption="Outlet live stock balances"
              columns={stockCols}
              data={stockQuery.data?.items ?? []}
              meta={stockQuery.data?.meta}
              isLoading={stockQuery.isLoading}
              onPageChange={setStockPage}
            />
          </TabsContent>
        ) : null}

        <TabsContent value="catalog" className="mt-4">
          <DataTable
            caption="Business ingredient master"
            columns={catalogCols}
            data={catalogQuery.data?.items ?? []}
            meta={catalogQuery.data?.meta}
            isLoading={catalogQuery.isLoading}
            onPageChange={setPage}
          />
        </TabsContent>
      </Tabs>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.name}` : 'New Ingredient'}
        size="md"
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="ing-name" className="block text-sm font-medium">
              Ingredient Name *
            </label>
            <Input
              id="ing-name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
              className="mt-1"
            />
          </div>
          {!editing ? (
            <div>
              <label htmlFor="ing-code" className="block text-sm font-medium">
                SKU / Code *
              </label>
              <Input
                id="ing-code"
                value={formCode}
                onChange={(e) => setFormCode(e.target.value)}
                required
                placeholder="e.g. ING_PANEER"
                className="mt-1 uppercase"
              />
            </div>
          ) : null}
          <div>
            <label className="block text-sm font-medium">Unit *</label>
            <Select value={formUnit} onValueChange={(v) => setFormUnit(v as IngredientUnit)}>
              <SelectTrigger className="mt-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNITS.map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ing-reorder" className="block text-sm font-medium">
                Reorder Threshold
              </label>
              <Input
                id="ing-reorder"
                type="number"
                step="0.01"
                value={formReorderLevel}
                onChange={(e) => setFormReorderLevel(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ing-cost" className="block text-sm font-medium">
                Standard Cost (INR)
              </label>
              <Input
                id="ing-cost"
                type="number"
                step="0.01"
                value={formStandardCost}
                onChange={(e) => setFormStandardCost(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Ingredient'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={Boolean(adjustTarget)}
        onOpenChange={(o) => !o && setAdjustTarget(null)}
        title="Manual Stock Adjustment"
        size="md"
        isBusy={adjustMutation.isPending}
      >
        {adjustTarget ? (
          <IngredientAdjustForm
            ingredientName={adjustTarget.ingredient.name}
            isPending={adjustMutation.isPending}
            onCancel={() => setAdjustTarget(null)}
            onSubmit={(payload) =>
              adjustMutation.mutate({ ...payload, ingredientId: adjustTarget.ingredientId })
            }
          />
        ) : null}
      </SideDrawer>

      <SideDrawer
        open={Boolean(transferTarget)}
        onOpenChange={(o) => !o && setTransferTarget(null)}
        title="Inter-Outlet Stock Transfer"
        size="md"
        isBusy={transferMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            transferMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="tr-outlet" className="block text-sm font-medium">
              Destination Outlet UUID *
            </label>
            <Input
              id="tr-outlet"
              value={transferOutletId}
              onChange={(e) => setTransferOutletId(e.target.value)}
              required
              placeholder="Target outlet UUID"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="tr-qty" className="block text-sm font-medium">
              Transfer Quantity *
            </label>
            <Input
              id="tr-qty"
              type="number"
              step="0.0001"
              min="0.0001"
              value={transferQty}
              onChange={(e) => setTransferQty(e.target.value)}
              required
              className="mt-1 tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setTransferTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={transferMutation.isPending}>
              Transfer Stock
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={Boolean(ledgerIngredientId)}
        onOpenChange={(o) => !o && setLedgerIngredientId(null)}
        title="Ingredient Stock Ledger"
        size="lg"
      >
        <div className="space-y-2">
          {(ledgerQuery.data?.items ?? []).map((entry: StockLedgerEntry) => (
            <div
              key={entry.id}
              className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] p-3 text-xs"
            >
              <div>
                <StatusBadge status={entry.movementType} />
                <p className="mt-1 text-[var(--ink-muted)]">
                  {formatInTimezone(entry.performedAt)}
                  {entry.notes ? ` • ${entry.notes}` : ''}
                </p>
              </div>
              <div className="text-right font-semibold tabular-nums">
                <p>{entry.qty}</p>
                <p className="text-[var(--ink-muted)]">{formatCurrency(entry.totalCost)}</p>
              </div>
            </div>
          ))}
          {ledgerQuery.data?.items.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No ledger movements recorded yet.</p>
          ) : null}
        </div>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Ingredient?"
        description={`Remove "${deleteTarget?.name ?? ''}" from the catalog?`}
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
