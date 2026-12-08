import { PageHeader } from '@/components/shared/PageHeader.js';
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
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ingredientsApi } from '../api/ingredients.api.js';
import { recipesApi } from '../api/recipes.api.js';
import { RecipeCostCard } from '../components/RecipeCostCard.js';
import type { IngredientUnit } from '../types/inventory.types.js';

interface RecipeDraftRow {
  ingredientId: string;
  quantity: string;
  unit: IngredientUnit;
}

export function RecipesPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.RECIPES_MANAGE);
  const queryClient = useQueryClient();

  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<RecipeDraftRow[]>([]);

  const itemsQuery = useQuery({
    queryKey: businessId ? ['inventory', 'menu-items', businessId] : ['inventory', 'menu-items'],
    queryFn: () => recipesApi.listMenuItems(businessId!),
    enabled: Boolean(businessId),
  });

  const ingredientsQuery = useQuery({
    queryKey: businessId
      ? queryKeys.inventory.ingredients(businessId, { limit: 100 })
      : ['inventory', 'ingredients', 'all'],
    queryFn: () => ingredientsApi.listIngredients(businessId!, { limit: 100 }),
    enabled: Boolean(businessId),
  });

  const menuItems = itemsQuery.data?.items ?? [];
  const activeItem = menuItems.find((i) => i.id === selectedItemId) ?? menuItems[0] ?? null;

  const costQuery = useQuery({
    queryKey:
      businessId && activeItem
        ? queryKeys.inventory.recipeCost(businessId, activeItem.id)
        : ['inventory', 'recipe-cost', 'none'],
    queryFn: () => recipesApi.getRecipeCost(businessId!, activeItem!.id),
    enabled: Boolean(businessId && activeItem),
  });

  useEffect(() => {
    if (costQuery.data) {
      setDrafts(
        costQuery.data.lines.map((l) => ({
          ingredientId: l.ingredientId,
          quantity: l.quantity,
          unit: l.unit,
        })),
      );
    }
  }, [costQuery.data]);

  const saveRecipeMutation = useMutation({
    mutationFn: () =>
      recipesApi.setRecipe(
        businessId!,
        activeItem!.id,
        drafts.map((d) => ({
          ingredientId: d.ingredientId,
          quantity: Number.parseFloat(d.quantity) || 0.1,
          unit: d.unit,
        })),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.inventory.recipeCost(businessId!, activeItem!.id),
      });
      toast.success('Recipe BOM & food cost saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Recipe BOM & Food Costing" description="Configure menu recipes." />
        <TenantScopeRequiredNotice scope="business" moduleName="Recipes & Food Costing" />
      </div>
    );
  }

  const allIngredients = ingredientsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recipes & Food Costing"
        description="Link raw ingredients to menu items for automatic stock deduction and margin tracking."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-2 lg:col-span-4">
          <h2 className="text-xs font-semibold uppercase text-[var(--ink-secondary)]">
            Menu Items ({menuItems.length})
          </h2>
          <div className="max-h-[65vh] space-y-1.5 overflow-y-auto pr-1">
            {menuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedItemId(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm ${
                  activeItem?.id === item.id
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="truncate">{item.name}</span>
                <span className="text-xs tabular-nums">{formatCurrency(item.basePrice)}</span>
              </button>
            ))}
            {menuItems.length === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No menu items found for this business.
              </p>
            ) : null}
          </div>
        </section>

        <section className="space-y-5 lg:col-span-8">
          <RecipeCostCard
            menuItemName={activeItem?.name ?? 'Menu Item'}
            sellingPrice={activeItem?.basePrice ?? '0.00'}
            costData={costQuery.data ?? null}
          />

          {canManage && activeItem ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                  Edit Recipe Ingredients
                </h3>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={allIngredients.length === 0}
                  onClick={() => {
                    const first = allIngredients[0];
                    if (!first) return;
                    setDrafts((prev) => [
                      ...prev,
                      { ingredientId: first.id, quantity: '0.1', unit: first.unit },
                    ]);
                  }}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add Ingredient Line
                </Button>
              </div>

              <div className="space-y-2.5">
                {drafts.map((row, idx) => (
                  <div key={`${row.ingredientId}-${idx}`} className="grid grid-cols-12 gap-2">
                    <div className="col-span-6">
                      <Select
                        value={row.ingredientId}
                        onValueChange={(id) => {
                          const ing = allIngredients.find((i) => i.id === id);
                          setDrafts((prev) =>
                            prev.map((d, i) =>
                              i === idx ? { ...d, ingredientId: id, unit: ing?.unit ?? d.unit } : d,
                            ),
                          );
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {allIngredients.map((ing) => (
                            <SelectItem key={ing.id} value={ing.id}>
                              {ing.name} ({ing.unit})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-4">
                      <Input
                        type="number"
                        step="0.0001"
                        value={row.quantity}
                        onChange={(e) =>
                          setDrafts((prev) =>
                            prev.map((d, i) =>
                              i === idx ? { ...d, quantity: e.target.value } : d,
                            ),
                          )
                        }
                        className="tabular-nums"
                      />
                    </div>
                    <div className="col-span-2 flex justify-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="size-4 text-[var(--status-danger)]" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  disabled={saveRecipeMutation.isPending}
                  onClick={() => saveRecipeMutation.mutate()}
                >
                  <Save className="size-4" aria-hidden="true" />
                  {saveRecipeMutation.isPending ? 'Saving...' : 'Save Recipe BOM'}
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
