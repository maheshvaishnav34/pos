import { DataTable } from '@/components/shared/DataTable.js';
import { DietaryIcon } from '@/components/shared/DietaryIcon.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { MenuItem, MenuItemType } from '@/types/menu.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Link2, Pencil, Plus, Power } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { menuApi } from '../api/menu.api.js';

export function ItemsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.MENU_MANAGE);
  const canToggle = hasPermission(currentUser, PERMISSIONS.MENU_AVAILABILITY_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState<string>('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);

  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [itemType, setItemType] = useState<MenuItemType>('VEG');
  const [basePrice, setBasePrice] = useState('250.00');
  const [autoToggleByStock, setAutoToggleByStock] = useState(false);
  const [prepStepsText, setPrepStepsText] = useState('');

  const [variantName, setVariantName] = useState('');
  const [variantPrice, setVariantPrice] = useState('');

  const categoriesQuery = useQuery({
    queryKey: businessId
      ? queryKeys.menu.categories({ businessId })
      : ['menu', 'categories', 'none'],
    queryFn: () => menuApi.listCategories(businessId!, { limit: 100 }),
    enabled: Boolean(businessId),
  });

  const itemsQuery = useQuery({
    queryKey: businessId
      ? queryKeys.menu.items({ businessId, page, search, itemTypeFilter })
      : ['menu', 'items', 'none'],
    queryFn: () =>
      menuApi.listItems(businessId!, {
        page,
        limit: 20,
        search: search.trim() || undefined,
        itemType: (itemTypeFilter as MenuItemType) || undefined,
      }),
    enabled: Boolean(businessId),
  });

  const openEditor = (item?: MenuItem) => {
    if (item) {
      setEditing(item);
      setCategoryId(item.categoryId);
      setName(item.name);
      setSku(item.sku ?? '');
      setShortCode(item.shortCode ?? '');
      setItemType(item.itemType);
      setBasePrice(String(item.basePrice));
      setAutoToggleByStock(Boolean(item.autoToggleByStock));
      setPrepStepsText(
        Array.isArray(item.prepSteps)
          ? item.prepSteps.join('\n')
          : typeof item.prepSteps === 'string'
            ? item.prepSteps
            : '',
      );
    } else {
      setEditing(null);
      setCategoryId(categoriesQuery.data?.items[0]?.id ?? '');
      setName('');
      setSku('');
      setShortCode('');
      setItemType('VEG');
      setBasePrice('250.00');
      setAutoToggleByStock(false);
      setPrepStepsText('');
    }
    setDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const prepSteps = prepStepsText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      return editing
        ? menuApi.updateItem(editing.id, {
            categoryId,
            name: name.trim(),
            sku: sku.trim() || undefined,
            shortCode: shortCode.trim() || undefined,
            itemType,
            basePrice: basePrice.trim(),
            autoToggleByStock,
            prepSteps: prepSteps.length > 0 ? prepSteps : undefined,
          })
        : menuApi.createItem({
            businessId: businessId!,
            categoryId,
            name: name.trim(),
            sku: sku.trim() || undefined,
            shortCode: shortCode.trim() || undefined,
            itemType,
            basePrice: basePrice.trim(),
            autoToggleByStock,
            prepSteps: prepSteps.length > 0 ? prepSteps : undefined,
          });
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success(editing ? 'Menu item updated' : 'Menu item created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const toggleAvailabilityMutation = useMutation({
    mutationFn: ({ item }: { item: MenuItem }) =>
      menuApi.updateItemAvailability(item.id, {
        businessId: businessId!,
        outletId: outletId ?? undefined,
        isManuallyEnabled: item.status !== 'ACTIVE',
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Item availability updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const addVariantMutation = useMutation({
    mutationFn: () =>
      menuApi.addVariant(editing!.id, {
        businessId: businessId!,
        name: variantName.trim(),
        price: variantPrice.trim(),
      }),
    onSuccess: async () => {
      setVariantName('');
      setVariantPrice('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Variant added');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<MenuItem, unknown>[] = useMemo(
    () => [
      {
        id: 'item',
        header: 'Menu Item',
        cell: ({ row }) => (
          <div className="flex items-start gap-2.5">
            <DietaryIcon itemType={row.original.itemType} />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-semibold text-[var(--ink-primary)]">{row.original.name}</p>
                {row.original.autoToggleByStock ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                    <Link2 className="size-3" aria-hidden="true" />
                    Stock-Linked
                  </span>
                ) : null}
                {row.original.stockStatus === 'SOLD_OUT' ? (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    AUTO SOLD OUT
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                {row.original.categoryName ?? 'Uncategorized'}
                {row.original.shortCode ? ` • ${row.original.shortCode}` : ''}
                {row.original.sku ? ` • SKU: ${row.original.sku}` : ''}
              </p>
            </div>
          </div>
        ),
      },
      {
        id: 'price',
        header: 'Base Price',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.basePrice)}
          </span>
        ),
      },
      {
        id: 'variants',
        header: 'Variants',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {row.original.variants?.length ?? 0} variant(s)
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Availability',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            {canToggle ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => toggleAvailabilityMutation.mutate({ item: row.original })}
              >
                <Power className="size-3.5" aria-hidden="true" />
                {row.original.status === 'ACTIVE' ? 'OFF' : 'ON'}
              </Button>
            ) : null}
            {canManage ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Edit item"
                onClick={() => openEditor(row.original)}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage, canToggle, toggleAvailabilityMutation],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Menu Items & Variants"
          description="Catalog items, dietary markers & quick ON/OFF."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Items" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Items & Variants"
        description="Search by name, SKU, short code, or barcode and toggle ON/OFF availability instantly."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor()}>
              <Plus className="size-4" aria-hidden="true" />
              Add Menu Item
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-3">
        <div className="w-72">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, SKU, short code..."
          />
        </div>
        <select
          value={itemTypeFilter}
          onChange={(e) => {
            setItemTypeFilter(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
        >
          <option value="">All Dietary Types</option>
          <option value="VEG">Veg</option>
          <option value="NON_VEG">Non-Veg</option>
          <option value="EGG">Egg</option>
          <option value="VEGAN">Vegan</option>
          <option value="BEVERAGE">Beverage</option>
          <option value="COMBO">Combo</option>
        </select>
      </div>

      <DataTable
        caption="Menu items and variants"
        columns={columns}
        data={itemsQuery.data?.items ?? []}
        meta={itemsQuery.data?.meta}
        isLoading={itemsQuery.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit Item: ${editing.name}` : 'Create Menu Item'}
        size="lg"
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="mi-cat" className="block text-sm font-medium">
                Category *
              </label>
              <select
                id="mi-cat"
                required
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="">Select category...</option>
                {(categoriesQuery.data?.items ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="mi-type" className="block text-sm font-medium">
                Dietary Type
              </label>
              <select
                id="mi-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value as MenuItemType)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="VEG">Veg</option>
                <option value="NON_VEG">Non-Veg</option>
                <option value="EGG">Egg</option>
                <option value="VEGAN">Vegan</option>
                <option value="BEVERAGE">Beverage</option>
                <option value="COMBO">Combo</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="mi-name" className="block text-sm font-medium">
              Item Name *
            </label>
            <Input
              id="mi-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Paneer Tikka Masala"
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="mi-price" className="block text-sm font-medium">
                Base Price (INR) *
              </label>
              <Input
                id="mi-price"
                required
                value={basePrice}
                onChange={(e) => setBasePrice(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="mi-code" className="block text-sm font-medium">
                Short Code
              </label>
              <Input
                id="mi-code"
                value={shortCode}
                onChange={(e) => setShortCode(e.target.value)}
                placeholder="PTM"
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label htmlFor="mi-sku" className="block text-sm font-medium">
                SKU
              </label>
              <Input
                id="mi-sku"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="SKU-101"
                className="mt-1 uppercase"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={autoToggleByStock}
              onChange={(e) => setAutoToggleByStock(e.target.checked)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            Auto-flag item unavailable when linked recipe ingredient stock hits zero
          </label>

          <div>
            <label htmlFor="mi-prep-steps" className="block text-sm font-medium">
              Kitchen Prep SOP Steps (one step per line)
            </label>
            <textarea
              id="mi-prep-steps"
              rows={3}
              value={prepStepsText}
              onChange={(e) => setPrepStepsText(e.target.value)}
              placeholder={
                '1. Marinate paneer cubes\n2. Char in tandoor 6 min\n3. Finish with butter & mint chutney'
              }
              className="mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 py-2 text-xs text-[var(--ink-primary)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update Item' : 'Create Item'}
            </Button>
          </div>
        </form>

        {editing ? (
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Item Variants</h3>
            <div className="mt-2 space-y-1.5 text-xs">
              {(editing.variants ?? []).map((v) => (
                <div
                  key={v.id}
                  className="flex items-center justify-between rounded-lg bg-[var(--surface-subtle)] px-3 py-1.5"
                >
                  <span>{v.name}</span>
                  <span className="font-semibold tabular-nums">{formatCurrency(v.price)}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Input
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
                placeholder="Half / Full / Large"
              />
              <Input
                value={variantPrice}
                onChange={(e) => setVariantPrice(e.target.value)}
                placeholder="180.00"
                className="w-28 tabular-nums"
              />
              <Button
                type="button"
                variant="outline"
                disabled={
                  !variantName.trim() || !variantPrice.trim() || addVariantMutation.isPending
                }
                onClick={() => addVariantMutation.mutate()}
              >
                Add
              </Button>
            </div>
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
