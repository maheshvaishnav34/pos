import type { MenuItemType } from '@/types/menu.types.js';

const DIETARY_META: Record<
  MenuItemType,
  { label: string; borderClass: string; fillClass: string; textLabel: string }
> = {
  VEG: {
    label: 'Veg',
    borderClass: 'border-emerald-600',
    fillClass: 'bg-emerald-600',
    textLabel: 'Veg',
  },
  VEGAN: {
    label: 'Vegan',
    borderClass: 'border-green-700',
    fillClass: 'bg-green-700',
    textLabel: 'Vegan',
  },
  NON_VEG: {
    label: 'Non-Veg',
    borderClass: 'border-red-600',
    fillClass: 'bg-red-600',
    textLabel: 'Non-Veg',
  },
  EGG: {
    label: 'Egg',
    borderClass: 'border-amber-600',
    fillClass: 'bg-amber-600',
    textLabel: 'Egg',
  },
  BEVERAGE: {
    label: 'Beverage',
    borderClass: 'border-sky-600',
    fillClass: 'bg-sky-600',
    textLabel: 'Beverage',
  },
  COMBO: {
    label: 'Combo',
    borderClass: 'border-purple-600',
    fillClass: 'bg-purple-600',
    textLabel: 'Combo',
  },
  OTHER: {
    label: 'Other',
    borderClass: 'border-slate-500',
    fillClass: 'bg-slate-500',
    textLabel: 'Item',
  },
};

export function DietaryIcon({
  itemType,
  showLabel = false,
}: {
  itemType: MenuItemType;
  showLabel?: boolean;
}) {
  const meta = DIETARY_META[itemType] ?? DIETARY_META.OTHER;
  return (
    <span className="inline-flex items-center gap-1.5" title={meta.label}>
      <span
        className={`inline-flex size-4 items-center justify-center rounded-xs border-2 ${meta.borderClass}`}
        aria-label={meta.label}
        role="img"
      >
        <span className={`size-2 rounded-full ${meta.fillClass}`} />
      </span>
      {showLabel ? <span className="text-xs font-medium">{meta.textLabel}</span> : null}
    </span>
  );
}
