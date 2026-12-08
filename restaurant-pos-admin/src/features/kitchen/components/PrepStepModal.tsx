import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { menuApi } from '@/features/menu/api/menu.api.js';
import { queryKeys } from '@/lib/query-keys.js';
import type { KotItem } from '@/stores/kitchen.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { ChefHat, ListOrdered } from 'lucide-react';

export function PrepStepModal({ item, onClose }: { item: KotItem | null; onClose: () => void }) {
  const businessId = useTenantStore((s) => s.selectedBusinessId);

  const itemsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.items({ businessId, limit: 100 }) : ['menu', 'prep'],
    queryFn: () => menuApi.listItems(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && item),
  });

  const matchedMenuItem = item
    ? (itemsQuery.data?.items ?? []).find((m) => m.id === item.menuItemId)
    : undefined;

  const rawSteps = matchedMenuItem?.prepSteps;
  const steps: string[] = Array.isArray(rawSteps)
    ? rawSteps
    : typeof rawSteps === 'string' && rawSteps.trim()
      ? rawSteps
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : matchedMenuItem?.description
        ? [matchedMenuItem.description]
        : [
            'Verify portion size, garnish, and allergen notes on KOT.',
            'Plate hot and serve immediately via pass counter.',
          ];

  return (
    <SideDrawer
      open={Boolean(item)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={item ? `${item.name} — Prep SOP` : 'Dish Prep SOP'}
      description="Standardized kitchen preparation steps & ticket modifiers."
    >
      {item ? (
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] p-3">
            <p className="flex items-center gap-1.5 font-bold text-[var(--ink-primary)]">
              <ChefHat className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
              Quantity: {item.quantity}× {item.variantName ? `(${item.variantName})` : ''}
            </p>
            {item.modifiers && item.modifiers.length > 0 ? (
              <p className="mt-1 text-xs text-sky-700 dark:text-sky-300">
                Modifiers: {item.modifiers.map((m) => m.name).join(', ')}
              </p>
            ) : null}
            {item.notes ? (
              <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Chef Note: {item.notes}
              </p>
            ) : null}
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wide text-[var(--ink-secondary)] uppercase">
              <ListOrdered className="size-3.5" aria-hidden="true" />
              Cooking & Plating Steps
            </h3>
            <ol className="list-inside list-decimal space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
              {steps.map((step, idx) => (
                <li key={idx} className="text-sm text-[var(--ink-primary)]">
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </div>
      ) : null}
    </SideDrawer>
  );
}
