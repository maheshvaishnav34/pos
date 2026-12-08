import { DietaryIcon } from '@/components/shared/DietaryIcon.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { apiGet } from '@/lib/api-client.js';
import { addDecimal, Decimal, formatCurrency } from '@/lib/decimal.js';
import type { MenuItem } from '@/types/menu.types.js';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

interface ItemModifierOption {
  id: string;
  name: string;
  price: string;
}

interface ItemModifierGroup {
  id: string;
  name: string;
  minSelection: number;
  maxSelection: number;
  isRequired: boolean;
  options: ItemModifierOption[];
}

interface DetailedMenuItem extends MenuItem {
  modifierGroups?: ItemModifierGroup[];
  modifierLinks?: Array<{ modifierGroup: ItemModifierGroup }>;
}

const QUICK_NOTES = ['Less Spicy', 'Extra Spicy', 'No Onion/Garlic', 'Jain Prep', 'Serve Hot'];

export interface SelectedCartConfiguration {
  variantId?: string;
  variantName?: string;
  unitPrice: string;
  modifiers: Array<{ modifierOptionId: string; name: string; price: string }>;
  notes?: string;
}

export function VariantModifierModal({
  item,
  businessId,
  onClose,
  onConfirm,
}: {
  item: MenuItem | null;
  businessId: string;
  onClose: () => void;
  onConfirm: (item: MenuItem, config: SelectedCartConfiguration) => void;
}) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const detailQuery = useQuery({
    queryKey: ['menu', 'item-detail', item?.id],
    queryFn: () => apiGet<DetailedMenuItem>(`/menu/items/${item!.id}`, { params: { businessId } }),
    enabled: Boolean(item?.id && businessId),
  });

  const detail = detailQuery.data ?? (item as DetailedMenuItem | null);
  const variants = detail?.variants ?? [];
  const modifierGroups: ItemModifierGroup[] = useMemo(() => {
    if (detail?.modifierGroups?.length) return detail.modifierGroups;
    if (detail?.modifierLinks?.length) {
      return detail.modifierLinks.map((l) => l.modifierGroup);
    }
    return [];
  }, [detail]);

  useEffect(() => {
    if (!item) return;
    setSelectedVariantId(item.variants?.[0]?.id ?? '');
    setSelectedOptionIds([]);
    setNotes('');
  }, [item]);

  const selectedVariant = variants.find((v) => v.id === selectedVariantId);
  const baseUnitPrice = selectedVariant ? selectedVariant.price : (item?.basePrice ?? '0.00');

  const allOptions = useMemo(() => modifierGroups.flatMap((g) => g.options), [modifierGroups]);

  const selectedModifiers = allOptions.filter((opt) => selectedOptionIds.includes(opt.id));
  const modifiersSum = selectedModifiers.reduce(
    (acc, o) => addDecimal(acc, o.price),
    new Decimal(0),
  );
  const finalUnitPrice = addDecimal(baseUnitPrice, modifiersSum).toFixed(2);

  const toggleOption = (group: ItemModifierGroup, optionId: string) => {
    setSelectedOptionIds((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((id) => id !== optionId);
      }
      if (group.maxSelection === 1) {
        const groupOptionIds = new Set(group.options.map((o) => o.id));
        return [...prev.filter((id) => !groupOptionIds.has(id)), optionId];
      }
      return [...prev, optionId];
    });
  };

  return (
    <SideDrawer
      open={Boolean(item)}
      onOpenChange={(o) => !o && onClose()}
      title={item ? item.name : 'Customize Item'}
      description="Select portion variant, add-ons, and kitchen instructions."
    >
      {item ? (
        <div className="space-y-5">
          <div className="flex items-center gap-2 rounded-xl bg-[var(--surface-muted)] p-3">
            <DietaryIcon itemType={item.itemType} />
            <div>
              <p className="text-sm font-bold">{item.name}</p>
              <p className="text-xs text-[var(--ink-muted)]">
                Base: {formatCurrency(item.basePrice)}
              </p>
            </div>
          </div>

          {variants.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                Choose Variant
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {variants.map((v) => {
                  const active = selectedVariantId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelectedVariantId(v.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                      }`}
                    >
                      <span>{v.name}</span>
                      <span className="tabular-nums">{formatCurrency(v.price)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {modifierGroups.map((group) => (
            <section key={group.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                  {group.name}
                </h3>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  {group.isRequired ? 'Required' : 'Optional'} (max {group.maxSelection})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {group.options.map((opt) => {
                  const checked = selectedOptionIds.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleOption(group, opt.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                        checked
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
                      }`}
                    >
                      <span>{opt.name}</span>
                      <span className="tabular-nums">+{formatCurrency(opt.price)}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}

          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[var(--ink-muted)]">
              Cooking Instructions
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_NOTES.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setNotes((prev) => (prev ? `${prev}, ${chip}` : chip))}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--brand-primary)]"
                >
                  + {chip}
                </button>
              ))}
            </div>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Custom kitchen note..."
            />
          </section>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
            <div>
              <p className="text-xs text-[var(--ink-muted)]">Configured Unit Price</p>
              <p className="text-lg font-bold tabular-nums text-[var(--brand-primary)]">
                {formatCurrency(finalUnitPrice)}
              </p>
            </div>
            <Button
              type="button"
              onClick={() => {
                onConfirm(item, {
                  variantId: selectedVariant?.id,
                  variantName: selectedVariant?.name,
                  unitPrice: finalUnitPrice,
                  modifiers: selectedModifiers.map((m) => ({
                    modifierOptionId: m.id,
                    name: m.name,
                    price: m.price,
                  })),
                  notes: notes.trim() || undefined,
                });
                onClose();
              }}
            >
              Add to Cart
            </Button>
          </div>
        </div>
      ) : null}
    </SideDrawer>
  );
}
