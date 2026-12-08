import { DietaryIcon } from '@/components/shared/DietaryIcon.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { menuApi } from '@/features/menu/api/menu.api.js';
import { tablesApi } from '@/features/tables/api/tables.api.js';
import { parseApiError } from '@/lib/api-error.js';
import {
  addDecimal,
  Decimal,
  formatCurrency,
  multiplyDecimal,
  toDecimalString,
} from '@/lib/decimal.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { MenuItem } from '@/types/menu.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Minus, Plus, QrCode, Repeat, Send, ShoppingBag, Smartphone } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ordersApi } from '../api/orders.api.js';

interface CaptainCartLine {
  item: MenuItem;
  quantity: number;
  notes: string;
}

const NOTE_CHIPS = ['Less Spicy', 'No Onion/Garlic', 'Jain Prep', 'Extra Crispy'];

export function CaptainMobilePosPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();

  const [sectionId, setSectionId] = useState('ALL');
  const [selectedTableId, setSelectedTableId] = useState(() => searchParams.get('tableId') ?? '');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CaptainCartLine[]>([]);
  const [lastSubmittedCart, setLastSubmittedCart] = useState<CaptainCartLine[]>([]);
  const [noteDraft, setNoteDraft] = useState('');
  const [upiModalOpen, setUpiModalOpen] = useState(false);

  const sectionsQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.sections(outletId) : ['tables', 'sections'],
    queryFn: () => tablesApi.listSections(outletId!),
    enabled: Boolean(outletId),
  });

  const tablesQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.list(outletId) : ['tables', 'list'],
    queryFn: () => tablesApi.listTables(outletId!),
    enabled: Boolean(outletId),
  });

  const ordersQuery = useQuery({
    queryKey: outletId ? queryKeys.orders.list(outletId, { limit: 50 }) : ['orders', 'captain'],
    queryFn: () => ordersApi.listOrders(outletId!, { limit: 50 }),
    enabled: Boolean(outletId),
  });

  const itemsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.items({ businessId, limit: 100 }) : ['menu', 'items'],
    queryFn: () => menuApi.listItems(businessId!, { limit: 100 }),
    enabled: Boolean(businessId),
  });

  const activeTableOrder = useMemo(() => {
    if (!selectedTableId) return undefined;
    return (ordersQuery.data?.items ?? []).find(
      (o) =>
        o.tableId === selectedTableId &&
        ['DRAFT', 'CONFIRMED', 'PREPARING', 'READY', 'SERVED'].includes(o.status),
    );
  }, [ordersQuery.data, selectedTableId]);

  const visibleTables = useMemo(
    () => (tablesQuery.data ?? []).filter((t) => sectionId === 'ALL' || t.sectionId === sectionId),
    [tablesQuery.data, sectionId],
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (itemsQuery.data?.items ?? []).filter((item) => {
      if (item.status !== 'ACTIVE') return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) || (item.shortCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [itemsQuery.data, search]);

  const addItem = (item: MenuItem) => {
    setCart((prev) => {
      const existing = prev.find((l) => l.item.id === item.id);
      if (existing) {
        return prev.map((l) => (l.item.id === item.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { item, quantity: 1, notes: noteDraft }];
    });
  };

  const updateQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => (l.item.id === itemId ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (acc, line) => addDecimal(acc, multiplyDecimal(line.item.basePrice, line.quantity)),
        new Decimal(0),
      ),
    [cart],
  );

  const dispatchMutation = useMutation({
    mutationFn: async () => {
      const targetOrder =
        activeTableOrder ??
        (await ordersApi.createOrder(outletId!, {
          orderType: 'DINE_IN',
          tableId: selectedTableId || undefined,
        }));

      for (const line of cart) {
        await ordersApi.addOrderItem(targetOrder.id, {
          menuItemId: line.item.id,
          quantity: line.quantity,
          notes: line.notes.trim() || undefined,
        });
      }
      await ordersApi.confirmAndSendKot(targetOrder.id);
      return targetOrder;
    },
    onSuccess: async (order) => {
      setLastSubmittedCart(cart);
      setCart([]);
      setNoteDraft('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success(`Captain KOT sent for ${order.orderNumber}`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId || !outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Captain Tablet Ordering"
          description="Table-side ordering with live KOT status & UPI QR."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Captain Ordering" />
      </div>
    );
  }

  const payableAmount = activeTableOrder
    ? activeTableOrder.balanceDue || activeTableOrder.totalAmount
    : toDecimalString(cartTotal);
  const upiUri = `upi://pay?pa=merchant@upi&pn=${encodeURIComponent(
    'Restaurant POS',
  )}&am=${encodeURIComponent(payableAmount)}&cu=INR`;

  return (
    <div className="space-y-4 pb-28">
      <PageHeader
        title="Captain Tablet POS"
        description="Single-hand floor ordering, repeat-last-order, and instant table-side UPI QR."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={lastSubmittedCart.length === 0}
              onClick={() => setCart(lastSubmittedCart)}
            >
              <Repeat className="size-3.5" aria-hidden="true" />
              Repeat Last
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setUpiModalOpen(true)}>
              <QrCode className="size-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
              Table UPI QR
            </Button>
          </div>
        }
      />

      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={sectionId === 'ALL' ? 'default' : 'outline'}
            onClick={() => setSectionId('ALL')}
          >
            All Floors
          </Button>
          {(sectionsQuery.data ?? []).map((sec) => (
            <Button
              key={sec.id}
              type="button"
              size="sm"
              variant={sectionId === sec.id ? 'default' : 'outline'}
              onClick={() => setSectionId(sec.id)}
            >
              {sec.name}
            </Button>
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {visibleTables.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedTableId(t.id)}
              className={`min-w-24 shrink-0 rounded-xl border p-2.5 text-left transition ${
                selectedTableId === t.id
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-muted)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-bold">{t.tableNumber}</span>
                <StatusBadge status={t.status} />
              </div>
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{t.capacity} seats</p>
            </button>
          ))}
        </div>

        {activeTableOrder ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950/30">
            <span className="font-semibold">
              Active Ticket: <code>{activeTableOrder.orderNumber}</code> •{' '}
              {formatCurrency(activeTableOrder.totalAmount)}
            </span>
            <StatusBadge status={activeTableOrder.status} />
          </div>
        ) : null}
      </div>

      <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Quick search dish or short code..."
            className="max-w-xs"
          />
          <div className="flex flex-wrap gap-1.5">
            {NOTE_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setNoteDraft(noteDraft === chip ? '' : chip)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  noteDraft === chip
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {visibleItems.map((item) => {
            const qty = cart.find((l) => l.item.id === item.id)?.quantity ?? 0;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="mt-0.5 text-xs font-bold tabular-nums text-[var(--brand-primary)]">
                      {formatCurrency(item.basePrice)}
                    </p>
                  </div>
                  <DietaryIcon itemType={item.itemType} />
                </div>
                <div className="mt-3 flex items-center justify-end gap-1.5">
                  {qty > 0 ? (
                    <>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => updateQty(item.id, -1)}
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </Button>
                      <span className="w-6 text-center text-sm font-bold tabular-nums">{qty}</span>
                    </>
                  ) : null}
                  <Button type="button" size="sm" onClick={() => addItem(item)}>
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom-docked thumb-friendly Captain cart bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-card)]/95 px-4 py-3 shadow-lg backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm">
            <ShoppingBag className="size-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <div>
              <p className="font-bold tabular-nums">
                {cart.reduce((s, c) => s + c.quantity, 0)} item(s) •{' '}
                {formatCurrency(toDecimalString(cartTotal))}
              </p>
              <p className="text-[11px] text-[var(--ink-muted)]">
                {selectedTableId
                  ? `Table ${visibleTables.find((t) => t.id === selectedTableId)?.tableNumber ?? ''}`
                  : 'Select a table above or send walk-in KOT'}
              </p>
            </div>
          </div>
          <Button
            type="button"
            disabled={cart.length === 0 || dispatchMutation.isPending}
            onClick={() => dispatchMutation.mutate()}
          >
            <Send className="size-4" aria-hidden="true" />
            Send Table KOT
          </Button>
        </div>
      </div>

      <SideDrawer
        open={upiModalOpen}
        onOpenChange={setUpiModalOpen}
        title="Table-Side UPI Payment QR"
        description="Let guests scan & pay directly at their table via any UPI app."
      >
        <div className="flex flex-col items-center space-y-4 py-4 text-center">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-4">
            <QRCodeSVG value={upiUri} size={200} />
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums text-[var(--brand-primary)]">
              {formatCurrency(payableAmount)}
            </p>
            <p className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
              <Smartphone className="size-3.5" aria-hidden="true" />
              Scan with GPay, PhonePe, Paytm or BHIM
            </p>
          </div>
        </div>
      </SideDrawer>
    </div>
  );
}
