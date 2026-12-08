import { DietaryIcon } from '@/components/shared/DietaryIcon.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { apiGet, apiPost } from '@/lib/api-client.js';
import { parseApiError } from '@/lib/api-error.js';
import {
  addDecimal,
  Decimal,
  formatCurrency,
  multiplyDecimal,
  toDecimalString,
} from '@/lib/decimal.js';
import type { MenuItemType } from '@/types/menu.types.js';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Leaf, Minus, Plus, ShoppingBag } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { LiveOrderTrackerBar } from '../components/LiveOrderTrackerBar.js';

interface QrVariant {
  id: string;
  name: string;
  price: string;
}

interface QrMenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  itemType: MenuItemType;
  basePrice: string;
  variants?: QrVariant[];
}

interface QrMenuResponse {
  outlet: { name: string; code: string; businessName: string; currency: string };
  table: { tableNumber: string; sectionName: string | null };
  categories: Array<{ id: string; name: string }>;
  items: QrMenuItem[];
}

interface QrCartLine {
  lineKey: string;
  id: string;
  variantId?: string;
  name: string;
  basePrice: string;
  notes?: string;
  qty: number;
}

export function QrOrderPage() {
  const { outletCode = '', tableCode = '' } = useParams<{
    outletCode: string;
    tableCode: string;
  }>();

  const [cart, setCart] = useState<QrCartLine[]>([]);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [placedOrderNumber, setPlacedOrderNumber] = useState<string | null>(null);
  const [pureVegOnly, setPureVegOnly] = useState(false);
  const [activeCategoryId, setActiveCategoryId] = useState<string>('ALL');

  const [sheetItem, setSheetItem] = useState<QrMenuItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [itemNote, setItemNote] = useState('');

  const menuQuery = useQuery({
    queryKey: ['public-qr-menu', outletCode, tableCode],
    queryFn: () =>
      apiGet<QrMenuResponse>(
        `/public/qr/${encodeURIComponent(outletCode)}/${encodeURIComponent(tableCode)}/menu`,
      ),
    enabled: Boolean(outletCode && tableCode),
  });

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      apiPost<{ orderNumber: string }>(
        `/public/qr/${encodeURIComponent(outletCode)}/${encodeURIComponent(tableCode)}/orders`,
        {
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          items: cart.map((c) => ({
            menuItemId: c.id,
            variantId: c.variantId,
            quantity: c.qty,
            notes: c.notes,
          })),
        },
      ),
    onSuccess: (res) => {
      setPlacedOrderNumber(res.orderNumber);
      setCart([]);
      toast.success(`Order ${res.orderNumber} sent to kitchen!`);
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const total = useMemo(
    () =>
      cart.reduce((acc, c) => addDecimal(acc, multiplyDecimal(c.basePrice, c.qty)), new Decimal(0)),
    [cart],
  );

  const addLine = (item: QrMenuItem, variant?: QrVariant, notes?: string) => {
    const lineKey = `${item.id}::${variant?.id ?? 'base'}::${notes ?? ''}`;
    const displayName = variant ? `${item.name} (${variant.name})` : item.name;
    const price = variant ? variant.price : item.basePrice;
    setCart((prev) => {
      const existing = prev.find((c) => c.lineKey === lineKey);
      if (existing) {
        return prev.map((c) => (c.lineKey === lineKey ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          lineKey,
          id: item.id,
          variantId: variant?.id,
          name: displayName,
          basePrice: price,
          notes,
          qty: 1,
        },
      ];
    });
  };

  if (menuQuery.isLoading) {
    return <div className="mx-auto max-w-lg p-6 text-center text-sm">Loading digital menu...</div>;
  }

  if (menuQuery.isError || !menuQuery.data) {
    return (
      <div className="mx-auto max-w-lg p-6 text-center text-sm text-rose-600">
        Table QR menu is unavailable. Please ask your server for assistance.
      </div>
    );
  }

  const data = menuQuery.data;
  const visibleCategories = data.categories.filter(
    (c) => activeCategoryId === 'ALL' || c.id === activeCategoryId,
  );

  return (
    <div className="mx-auto min-h-screen max-w-lg bg-[var(--surface-canvas)] p-4 pb-28">
      <header className="mb-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase text-[var(--brand-primary)]">
              {data.outlet.businessName}
            </p>
            <h1 className="text-xl font-bold text-[var(--ink-primary)]">{data.outlet.name}</h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Table {data.table.tableNumber}
              {data.table.sectionName ? ` • ${data.table.sectionName}` : ''}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={pureVegOnly}
            onClick={() => setPureVegOnly((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              pureVegOnly
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-[var(--border-strong)] bg-[var(--surface-card)] text-[var(--ink-secondary)]'
            }`}
          >
            <Leaf className="size-3.5" aria-hidden="true" />
            Pure Veg
          </button>
        </div>
      </header>

      <div className="sticky top-0 z-20 -mx-1 mb-4 flex gap-1.5 overflow-x-auto bg-[var(--surface-canvas)]/95 px-1 py-2 backdrop-blur">
        <button
          type="button"
          onClick={() => setActiveCategoryId('ALL')}
          className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
            activeCategoryId === 'ALL'
              ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
              : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)]'
          }`}
        >
          All
        </button>
        {data.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategoryId(cat.id)}
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
              activeCategoryId === cat.id
                ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)]'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {placedOrderNumber ? <LiveOrderTrackerBar orderNumber={placedOrderNumber} /> : null}

      <div className="space-y-6">
        {visibleCategories.map((cat) => {
          const catItems = data.items.filter((i) => {
            if (i.categoryId !== cat.id) return false;
            if (pureVegOnly && i.itemType !== 'VEG' && i.itemType !== 'VEGAN') return false;
            return true;
          });
          if (catItems.length === 0) return null;
          return (
            <section key={cat.id} className="space-y-2">
              <h2 className="text-sm font-bold tracking-wide text-[var(--ink-secondary)] uppercase">
                {cat.name}
              </h2>
              <div className="space-y-2">
                {catItems.map((item) => {
                  const inCartQty = cart
                    .filter((c) => c.id === item.id)
                    .reduce((sum, c) => sum + c.qty, 0);
                  const firstLine = cart.find((c) => c.id === item.id);
                  const hasVariants = (item.variants?.length ?? 0) > 0;

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 shadow-sm"
                    >
                      <div className="flex items-start gap-2">
                        <DietaryIcon itemType={item.itemType} />
                        <div>
                          <p className="text-sm font-semibold">{item.name}</p>
                          {item.description ? (
                            <p className="text-[11px] text-[var(--ink-muted)]">
                              {item.description}
                            </p>
                          ) : null}
                          <p className="mt-0.5 text-xs font-bold tabular-nums text-[var(--brand-primary)]">
                            {formatCurrency(item.basePrice)}
                            {hasVariants ? ' • Customizable' : ''}
                          </p>
                        </div>
                      </div>
                      {inCartQty > 0 && !hasVariants && firstLine ? (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="size-7"
                            aria-label={`Decrease ${item.name}`}
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) =>
                                    c.lineKey === firstLine.lineKey ? { ...c, qty: c.qty - 1 } : c,
                                  )
                                  .filter((c) => c.qty > 0),
                              )
                            }
                          >
                            <Minus className="size-3" aria-hidden="true" />
                          </Button>
                          <span className="w-5 text-center text-xs font-bold">{inCartQty}</span>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            className="size-7"
                            aria-label={`Increase ${item.name}`}
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.lineKey === firstLine.lineKey ? { ...c, qty: c.qty + 1 } : c,
                                ),
                              )
                            }
                          >
                            <Plus className="size-3" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            if (hasVariants) {
                              setSheetItem(item);
                              setSelectedVariantId(item.variants?.[0]?.id ?? '');
                              setItemNote('');
                            } else {
                              addLine(item);
                            }
                          }}
                        >
                          {inCartQty > 0 ? `Add (${inCartQty})` : 'Add'}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      {cart.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xl">
          <div className="mx-auto max-w-lg space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Your Name (optional)"
                className="h-9"
              />
              <Input
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="Phone (optional)"
                className="h-9"
              />
            </div>
            <Button
              type="button"
              className="w-full"
              disabled={placeOrderMutation.isPending}
              onClick={() => placeOrderMutation.mutate()}
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              Place Order • {formatCurrency(toDecimalString(total))}
            </Button>
          </div>
        </div>
      ) : null}

      <SideDrawer
        open={Boolean(sheetItem)}
        onOpenChange={(open) => {
          if (!open) setSheetItem(null);
        }}
        title={sheetItem ? `Customize ${sheetItem.name}` : 'Customize Dish'}
        description="Choose portion size & special kitchen instructions."
      >
        {sheetItem ? (
          <div className="space-y-4">
            {sheetItem.variants && sheetItem.variants.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase text-[var(--ink-secondary)]">
                  Select Size / Portion
                </p>
                {sheetItem.variants.map((v) => (
                  <label
                    key={v.id}
                    className={`flex cursor-pointer items-center justify-between rounded-xl border p-3 text-sm ${
                      selectedVariantId === v.id
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <input
                        type="radio"
                        name="qr-variant"
                        checked={selectedVariantId === v.id}
                        onChange={() => setSelectedVariantId(v.id)}
                      />
                      {v.name}
                    </span>
                    <span className="font-bold tabular-nums">{formatCurrency(v.price)}</span>
                  </label>
                ))}
              </div>
            ) : null}

            <div>
              <label htmlFor="qr-note" className="block text-xs font-semibold">
                Cooking Notes (Optional)
              </label>
              <Input
                id="qr-note"
                value={itemNote}
                onChange={(e) => setItemNote(e.target.value)}
                placeholder="e.g. Less spicy / No onion"
                className="mt-1"
              />
            </div>

            <Button
              type="button"
              className="w-full"
              onClick={() => {
                const chosenVariant = sheetItem.variants?.find((v) => v.id === selectedVariantId);
                addLine(sheetItem, chosenVariant, itemNote.trim() || undefined);
                setSheetItem(null);
              }}
            >
              Add to Table Cart
            </Button>
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
