import { DietaryIcon } from '@/components/shared/DietaryIcon.js';
import { ManagerPinDialog } from '@/components/shared/ManagerPinDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { menuApi } from '@/features/menu/api/menu.api.js';
import { settingsApi } from '@/features/settings/api/settings.api.js';
import { tablesApi } from '@/features/tables/api/tables.api.js';
import { parseApiError } from '@/lib/api-error.js';
import {
  addDecimal,
  Decimal,
  formatCurrency,
  multiplyDecimal,
  subtractDecimal,
  toDecimalString,
} from '@/lib/decimal.js';
import { readEncryptedCatalog, saveEncryptedCatalog } from '@/lib/offline-db.js';
import { dispatchThermalPrint } from '@/lib/printer-bridge.js';
import { queryKeys } from '@/lib/query-keys.js';
import {
  readOfflineOrdersQueue,
  useOfflineSyncStore,
  writeOfflineOrdersQueue,
} from '@/stores/offline-sync.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { MenuCategory, MenuItem } from '@/types/menu.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CloudOff,
  CreditCard,
  Minus,
  Pause,
  Percent,
  Plus,
  RefreshCw,
  Send,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ordersApi, type PosOrderType } from '../api/orders.api.js';
import {
  type SelectedCartConfiguration,
  VariantModifierModal,
} from '../components/VariantModifierModal.js';

interface CartLine {
  lineKey: string;
  menuItem: MenuItem;
  variantId?: string;
  variantName?: string;
  unitPrice: string;
  modifiers: Array<{ modifierOptionId: string; name: string; price: string }>;
  notes?: string;
  quantity: number;
}

const ORDER_TYPES_CYCLE: PosOrderType[] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY', 'PHONE_ORDER'];

export function PosTerminalPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pendingOrders = useOfflineSyncStore((s) => s.pendingOrders);
  const enqueueOrder = useOfflineSyncStore((s) => s.enqueueOrder);
  const markSyncedNow = useOfflineSyncStore((s) => s.markSyncedNow);

  const [orderType, setOrderType] = useState<PosOrderType>('DINE_IN');
  const [tableId, setTableId] = useState('');
  const [guestName, setGuestName] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);

  const [discountPercent, setDiscountPercent] = useState('');
  const [discountReason, setDiscountReason] = useState<string | null>(null);
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pendingActionMode, setPendingActionMode] = useState<'kot' | 'collect' | 'save' | 'hold'>(
    'kot',
  );

  const categoriesQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.categories({ businessId }) : ['menu', 'categories'],
    queryFn: async () => {
      try {
        const res = await menuApi.listCategories(businessId!, { limit: 100 });
        if (outletId) void saveEncryptedCatalog(businessId!, outletId, 'categories', res.items);
        return res;
      } catch (err) {
        if (outletId) {
          const cached = await readEncryptedCatalog<MenuCategory[]>(
            businessId!,
            outletId,
            'categories',
          );
          if (cached) {
            return {
              items: cached.data,
              meta: { page: 1, limit: 100, total: cached.data.length, totalPages: 1 },
            };
          }
        }
        throw err;
      }
    },
    enabled: Boolean(businessId),
  });

  const itemsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.items({ businessId, limit: 100 }) : ['menu', 'items'],
    queryFn: async () => {
      try {
        const res = await menuApi.listItems(businessId!, { limit: 100 });
        if (outletId) void saveEncryptedCatalog(businessId!, outletId, 'menu', res.items);
        return res;
      } catch (err) {
        if (outletId) {
          const cached = await readEncryptedCatalog<MenuItem[]>(businessId!, outletId, 'menu');
          if (cached) {
            return {
              items: cached.data,
              meta: { page: 1, limit: 100, total: cached.data.length, totalPages: 1 },
            };
          }
        }
        throw err;
      }
    },
    enabled: Boolean(businessId),
  });

  const tablesQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.list(outletId) : ['tables', 'list'],
    queryFn: () => tablesApi.listTables(outletId!),
    enabled: Boolean(outletId && orderType === 'DINE_IN'),
  });

  const posConfigQuery = useQuery({
    queryKey: outletId ? queryKeys.settings.pos(outletId) : ['settings', 'pos'],
    queryFn: () => settingsApi.getPosConfig(outletId!),
    enabled: Boolean(outletId),
  });

  const discountLimitPct = Number(posConfigQuery.data?.discountLimit ?? 10);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (itemsQuery.data?.items ?? []).filter((item) => {
      if (item.status !== 'ACTIVE') return false;
      if (selectedCategory !== 'ALL' && item.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.shortCode ?? '').toLowerCase().includes(q) ||
        (item.sku ?? '').toLowerCase().includes(q)
      );
    });
  }, [itemsQuery.data, selectedCategory, search]);

  const subtotal = useMemo(() => {
    return cart.reduce(
      (acc, line) => addDecimal(acc, multiplyDecimal(line.unitPrice, line.quantity)),
      new Decimal(0),
    );
  }, [cart]);

  const discountValue = useMemo(() => {
    const pct = Number(discountPercent);
    if (!discountPercent || Number.isNaN(pct) || pct <= 0) return new Decimal(0);
    return subtotal.mul(pct).div(100);
  }, [subtotal, discountPercent]);

  const estimatedTotal = useMemo(
    () => Decimal.max(new Decimal(0), subtractDecimal(subtotal, discountValue)),
    [subtotal, discountValue],
  );

  const addConfiguredLine = (item: MenuItem, config: SelectedCartConfiguration) => {
    const modKey = config.modifiers
      .map((m) => m.modifierOptionId)
      .sort()
      .join(',');
    const lineKey = `${item.id}::${config.variantId ?? 'base'}::${modKey}::${config.notes ?? ''}`;

    setCart((prev) => {
      const existing = prev.find((l) => l.lineKey === lineKey);
      if (existing) {
        return prev.map((l) => (l.lineKey === lineKey ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          lineKey,
          menuItem: item,
          variantId: config.variantId,
          variantName: config.variantName,
          unitPrice: config.unitPrice,
          modifiers: config.modifiers,
          notes: config.notes,
          quantity: 1,
        },
      ];
    });
  };

  const quickAddItem = (item: MenuItem) => {
    if ((item.variants?.length ?? 0) > 0) {
      setCustomizingItem(item);
      return;
    }
    addConfiguredLine(item, {
      unitPrice: item.basePrice,
      modifiers: [],
    });
  };

  const updateQty = (lineKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.lineKey === lineKey ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const submitOrderMutation = useMutation({
    mutationFn: async (opts: {
      mode: 'save' | 'kot' | 'collect' | 'hold';
      approvalReason?: string;
    }) => {
      if (!navigator.onLine) {
        throw new Error('OFFLINE');
      }
      const order = await ordersApi.createOrder(outletId!, {
        orderType,
        tableId: orderType === 'DINE_IN' && tableId ? tableId : undefined,
        guestName: guestName.trim() || undefined,
      });
      for (const line of cart) {
        await ordersApi.addOrderItem(order.id, {
          menuItemId: line.menuItem.id,
          variantId: line.variantId,
          quantity: line.quantity,
          notes: line.notes,
          modifiers:
            line.modifiers.length > 0
              ? line.modifiers.map((m) => ({ modifierOptionId: m.modifierOptionId, quantity: 1 }))
              : undefined,
        });
      }

      const pctNum = Number(discountPercent);
      if (discountPercent && !Number.isNaN(pctNum) && pctNum > 0) {
        await ordersApi.applyDiscount(order.id, {
          discountType: 'PERCENTAGE',
          value: toDecimalString(pctNum),
          label: `Counter ${pctNum}% Discount`,
          approvalReason: opts.approvalReason ?? discountReason ?? undefined,
        });
      }

      if (opts.mode === 'hold') {
        await ordersApi.holdOrder(order.id);
      } else if (opts.mode === 'kot' || opts.mode === 'collect') {
        await ordersApi.confirmAndSendKot(order.id);
      }
      return { order, mode: opts.mode, printedLines: [...cart] };
    },
    onSuccess: async ({ order, mode, printedLines }) => {
      if ((mode === 'kot' || mode === 'collect') && outletId) {
        void dispatchThermalPrint(outletId, {
          type: mode === 'kot' ? 'KOT' : 'RECEIPT',
          title: mode === 'kot' ? 'KITCHEN ORDER TICKET' : 'CUSTOMER BILL',
          orderNumber: order.orderNumber,
          lines: printedLines.map((l) => ({
            name: l.variantName ? `${l.menuItem.name} (${l.variantName})` : l.menuItem.name,
            qty: l.quantity,
            price: mode === 'collect' ? formatCurrency(l.unitPrice) : undefined,
            notes: l.notes,
          })),
          total: mode === 'collect' ? formatCurrency(toDecimalString(estimatedTotal)) : undefined,
          width: '80mm',
        });
      }
      setCart([]);
      setGuestName('');
      setDiscountPercent('');
      setDiscountReason(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success(
        mode === 'hold'
          ? `Order ${order.orderNumber} placed on HOLD`
          : `Order ${order.orderNumber} saved & routed`,
      );
      if (mode === 'collect') {
        navigate('/cashier');
      }
    },
    onError: async (err) => {
      if (err instanceof Error && (err.message === 'OFFLINE' || !navigator.onLine)) {
        const clientTempId = `TMP-${Date.now()}`;
        await enqueueOrder(outletId!, {
          idempotencyKey: `offline-${Date.now()}-${Math.random().toString(16).slice(2)}`,
          clientTempId,
          orderType,
          tableId: orderType === 'DINE_IN' && tableId ? tableId : undefined,
          guestName: guestName.trim() || undefined,
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            variantId: c.variantId,
            quantity: c.quantity,
            notes: c.notes,
          })),
        });
        setCart([]);
        toast.warning(`Offline mode: Encrypted order queued for sync (${clientTempId})`);
        return;
      }
      toast.error(parseApiError(err).message);
    },
  });

  const handleTriggerSubmit = (mode: 'save' | 'kot' | 'collect' | 'hold') => {
    if (cart.length === 0 || submitOrderMutation.isPending) return;
    const pctNum = Number(discountPercent);
    if (discountPercent && !Number.isNaN(pctNum) && pctNum > discountLimitPct && !discountReason) {
      setPendingActionMode(mode);
      setPinDialogOpen(true);
      return;
    }
    submitOrderMutation.mutate({ mode });
  };

  const syncMutation = useMutation({
    mutationFn: () => ordersApi.syncOfflineOrders(outletId!, readOfflineOrdersQueue()),
    onSuccess: async (res) => {
      writeOfflineOrdersQueue([]);
      markSyncedNow();
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success(`Synchronized ${res.syncedCount} offline order(s)`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  // Counter Keyboard Shortcuts (F1, F2, F8, F9)
  useHotkeys(
    'f1',
    (e) => {
      e.preventDefault();
      searchInputRef.current?.focus();
    },
    { enableOnFormTags: true },
  );
  useHotkeys(
    'f2',
    (e) => {
      e.preventDefault();
      setOrderType((prev) => {
        const idx = ORDER_TYPES_CYCLE.indexOf(prev);
        return ORDER_TYPES_CYCLE[(idx + 1) % ORDER_TYPES_CYCLE.length] ?? 'DINE_IN';
      });
    },
    { enableOnFormTags: true },
  );
  useHotkeys(
    'f4',
    (e) => {
      e.preventDefault();
      handleTriggerSubmit('hold');
    },
    { enableOnFormTags: true },
  );
  useHotkeys(
    'f8',
    (e) => {
      e.preventDefault();
      handleTriggerSubmit('kot');
    },
    { enableOnFormTags: true },
  );
  useHotkeys(
    'f9',
    (e) => {
      e.preventDefault();
      handleTriggerSubmit('collect');
    },
    { enableOnFormTags: true },
  );

  if (!businessId || !outletId) {
    return (
      <div className="space-y-6">
        <PageHeader title="POS Order Builder" description="3-click billing & KOT dispatch." />
        <TenantScopeRequiredNotice scope="outlet" moduleName="POS Order Builder" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="POS Order & Billing Screen"
        description="3-click billing with variants, modifiers, Manager PIN overrides & offline queue."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-1.5 text-[11px] text-[var(--ink-muted)] xl:flex">
              <kbd className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">F1</kbd>
              <span>Search</span>
              <kbd className="ml-1 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">
                F2
              </kbd>
              <span>Type</span>
              <kbd className="ml-1 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">
                F4
              </kbd>
              <span>Hold</span>
              <kbd className="ml-1 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">
                F8
              </kbd>
              <span>KOT</span>
              <kbd className="ml-1 rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono">
                F9
              </kbd>
              <span>Settle</span>
            </div>
            {pendingOrders.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate()}
              >
                <CloudOff className="size-4 text-amber-600" aria-hidden="true" />
                Sync {pendingOrders.length} Offline
                <RefreshCw className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.45fr_0.95fr]">
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            <Input
              ref={searchInputRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="[F1] Search dish, short code (PTM) or SKU..."
              className="max-w-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={selectedCategory === 'ALL' ? 'default' : 'outline'}
                onClick={() => setSelectedCategory('ALL')}
              >
                All
              </Button>
              {(categoriesQuery.data?.items ?? []).map((cat) => (
                <Button
                  key={cat.id}
                  type="button"
                  size="sm"
                  variant={selectedCategory === cat.id ? 'default' : 'outline'}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.name}
                </Button>
              ))}
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3">
            {filteredItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)]/60 p-3 transition hover:border-[var(--brand-primary)]"
              >
                <button type="button" onClick={() => quickAddItem(item)} className="text-left">
                  <div className="flex items-start gap-2">
                    <DietaryIcon itemType={item.itemType} />
                    <div>
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">{item.name}</p>
                      {item.shortCode ? (
                        <p className="font-mono text-[11px] text-[var(--ink-muted)]">
                          {item.shortCode}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </button>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => quickAddItem(item)}
                    className="font-bold tabular-nums text-[var(--brand-primary)]"
                  >
                    {formatCurrency(item.basePrice)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomizingItem(item)}
                    aria-label={`Customize ${item.name}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--brand-primary)]"
                  >
                    <SlidersHorizontal className="size-3" aria-hidden="true" />
                    Options
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value as PosOrderType)}
                className="h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-2 text-xs font-semibold"
              >
                <option value="DINE_IN">Dine-In</option>
                <option value="TAKEAWAY">Takeaway</option>
                <option value="DELIVERY">Delivery</option>
                <option value="PHONE_ORDER">Phone Order</option>
              </select>

              {orderType === 'DINE_IN' ? (
                <select
                  value={tableId}
                  onChange={(e) => setTableId(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-2 text-xs"
                >
                  <option value="">Select Table...</option>
                  {(tablesQuery.data ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.tableNumber} ({t.status})
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Guest Name"
                  className="h-9"
                />
              )}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-3">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <ShoppingCart className="size-3.5" aria-hidden="true" />
                  Order Cart ({cart.length})
                </span>
                {cart.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-[var(--status-danger)] hover:underline"
                  >
                    Clear
                  </button>
                ) : null}
              </div>

              <div className="max-h-64 space-y-2 overflow-y-auto">
                {cart.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                    Tap menu items on the left to build an order.
                  </p>
                ) : (
                  cart.map((line) => (
                    <div
                      key={line.lineKey}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--surface-muted)] p-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {line.menuItem.name}
                          {line.variantName ? ` (${line.variantName})` : ''}
                        </p>
                        {line.modifiers.length > 0 ? (
                          <p className="truncate text-[11px] text-[var(--ink-muted)]">
                            + {line.modifiers.map((m) => m.name).join(', ')}
                          </p>
                        ) : null}
                        {line.notes ? (
                          <p className="truncate text-[11px] italic text-amber-700">
                            Note: {line.notes}
                          </p>
                        ) : null}
                        <p className="text-[var(--ink-muted)]">{formatCurrency(line.unitPrice)}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-7"
                          onClick={() => updateQty(line.lineKey, -1)}
                        >
                          <Minus className="size-3" aria-hidden="true" />
                        </Button>
                        <span className="w-6 text-center font-bold tabular-nums">
                          {line.quantity}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          className="size-7"
                          onClick={() => updateQty(line.lineKey, 1)}
                        >
                          <Plus className="size-3" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-[var(--status-danger)]"
                          onClick={() => updateQty(line.lineKey, -line.quantity)}
                        >
                          <Trash2 className="size-3" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Percent
                  className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-[var(--ink-muted)]"
                  aria-hidden="true"
                />
                <Input
                  value={discountPercent}
                  onChange={(e) => {
                    setDiscountPercent(e.target.value);
                    setDiscountReason(null);
                  }}
                  placeholder={`Discount % (limit ${discountLimitPct}%)`}
                  inputMode="decimal"
                  className="h-8 pl-8 text-xs tabular-nums"
                />
              </div>
              {Number(discountPercent) > discountLimitPct ? (
                <span className="rounded bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800">
                  PIN Req
                </span>
              ) : null}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-[var(--ink-muted)]">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(toDecimalString(subtotal))}</span>
              </div>
              {discountValue.gt(0) ? (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({discountPercent}%)</span>
                  <span className="tabular-nums">
                    -{formatCurrency(toDecimalString(discountValue))}
                  </span>
                </div>
              ) : null}
              <div className="flex items-center justify-between text-sm font-bold text-[var(--ink-primary)]">
                <span>Estimated Total</span>
                <span className="tabular-nums text-[var(--brand-primary)]">
                  {formatCurrency(toDecimalString(estimatedTotal))}
                </span>
              </div>
            </div>

            {cart.length > 0 ? (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-2 dark:border-amber-900/50 dark:bg-amber-950/20">
                <p className="mb-1.5 flex items-center gap-1 text-[10px] font-bold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                  <Sparkles className="size-3" aria-hidden="true" />
                  Smart Upsell Pairings
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(itemsQuery.data?.items ?? [])
                    .filter(
                      (candidate) =>
                        candidate.status === 'ACTIVE' &&
                        (candidate.itemType === 'BEVERAGE' || candidate.itemType === 'COMBO') &&
                        !cart.some((c) => c.menuItem.id === candidate.id),
                    )
                    .slice(0, 3)
                    .map((upsell) => (
                      <button
                        key={upsell.id}
                        type="button"
                        onClick={() => quickAddItem(upsell)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-[var(--surface-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-primary)] transition hover:border-[var(--brand-primary)]"
                      >
                        <Plus className="size-3 text-[var(--brand-primary)]" aria-hidden="true" />
                        {upsell.name} • {formatCurrency(upsell.basePrice)}
                      </button>
                    ))}
                </div>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cart.length === 0 || submitOrderMutation.isPending}
                onClick={() => handleTriggerSubmit('save')}
              >
                Save Open
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cart.length === 0 || submitOrderMutation.isPending}
                onClick={() => handleTriggerSubmit('hold')}
              >
                <Pause className="size-3.5" aria-hidden="true" />
                Hold [F4]
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={cart.length === 0 || submitOrderMutation.isPending}
                onClick={() => handleTriggerSubmit('kot')}
              >
                <Send className="size-3.5" aria-hidden="true" />
                KOT [F8]
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={cart.length === 0 || submitOrderMutation.isPending}
                onClick={() => handleTriggerSubmit('collect')}
              >
                <CreditCard className="size-3.5" aria-hidden="true" />
                Settle [F9]
              </Button>
            </div>
          </div>
        </div>
      </div>

      <VariantModifierModal
        item={customizingItem}
        businessId={businessId}
        onClose={() => setCustomizingItem(null)}
        onConfirm={addConfiguredLine}
      />

      <ManagerPinDialog
        open={pinDialogOpen}
        onOpenChange={setPinDialogOpen}
        title="Manager Approval for Discount"
        description={`Entered discount (${discountPercent}%) exceeds the outlet limit of ${discountLimitPct}%.`}
        onAuthorize={({ reason }) => {
          setDiscountReason(reason);
          setPinDialogOpen(false);
          submitOrderMutation.mutate({ mode: pendingActionMode, approvalReason: reason });
        }}
      />
    </div>
  );
}
