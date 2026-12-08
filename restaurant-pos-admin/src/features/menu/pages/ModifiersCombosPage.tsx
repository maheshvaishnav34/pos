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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { menuApi } from '../api/menu.api.js';

export function ModifiersCombosPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.MENU_MANAGE);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'modifiers' | 'combos'>('modifiers');
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [isRequired, setIsRequired] = useState(false);

  const [comboOpen, setComboOpen] = useState(false);
  const [comboName, setComboName] = useState('');
  const [comboPrice, setComboPrice] = useState('399.00');
  const [comboItemId, setComboItemId] = useState('');

  const modifiersQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.modifiers({ businessId }) : ['menu', 'modifiers', 'none'],
    queryFn: () => menuApi.listModifierGroups(businessId!),
    enabled: Boolean(businessId),
  });

  const combosQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.combos({ businessId }) : ['menu', 'combos', 'none'],
    queryFn: () => menuApi.listCombos(businessId!),
    enabled: Boolean(businessId),
  });

  const itemsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.items({ businessId, limit: 100 }) : ['menu', 'items'],
    queryFn: () => menuApi.listItems(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && comboOpen),
  });

  const createGroupMutation = useMutation({
    mutationFn: () =>
      menuApi.createModifierGroup({
        businessId: businessId!,
        name: groupName.trim(),
        minSelection: isRequired ? 1 : 0,
        maxSelection: 3,
        isRequired,
      }),
    onSuccess: async () => {
      setGroupOpen(false);
      setGroupName('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Modifier group created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createComboMutation = useMutation({
    mutationFn: () =>
      menuApi.createCombo({
        businessId: businessId!,
        name: comboName.trim(),
        price: comboPrice.trim(),
        items: comboItemId ? [{ menuItemId: comboItemId, quantity: 1 }] : [],
      }),
    onSuccess: async () => {
      setComboOpen(false);
      setComboName('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Combo meal created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Modifiers & Combos"
          description="Add-on groups and combo meal builders."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Modifiers & Combos" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modifiers & Combos"
        description="Manage customization groups (spice, crust, toppings) and bundled combo meals."
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => (tab === 'modifiers' ? setGroupOpen(true) : setComboOpen(true))}
            >
              <Plus className="size-4" aria-hidden="true" />
              {tab === 'modifiers' ? 'New Modifier Group' : 'New Combo Meal'}
            </Button>
          ) : null
        }
      />

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === 'modifiers' ? 'default' : 'outline'}
          onClick={() => setTab('modifiers')}
        >
          Modifier Groups ({modifiersQuery.data?.length ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'combos' ? 'default' : 'outline'}
          onClick={() => setTab('combos')}
        >
          Combos ({combosQuery.data?.length ?? 0})
        </Button>
      </div>

      {tab === 'modifiers' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(modifiersQuery.data ?? []).map((grp) => (
            <div
              key={grp.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[var(--ink-primary)]">{grp.name}</h3>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Select {grp.minSelection}–{grp.maxSelection} •{' '}
                    {grp.isRequired ? 'Required' : 'Optional'}
                  </p>
                </div>
                <StatusBadge status={grp.status} />
              </div>
              <div className="mt-3 space-y-1 text-xs">
                {grp.options.map((opt) => (
                  <div
                    key={opt.id}
                    className="flex justify-between rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1"
                  >
                    <span>{opt.name}</span>
                    <span className="font-mono font-semibold">{formatCurrency(opt.price)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(combosQuery.data ?? []).map((combo) => (
            <div
              key={combo.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <h3 className="font-bold text-[var(--ink-primary)]">{combo.name}</h3>
                <StatusBadge status={combo.status} />
              </div>
              <p className="mt-2 text-lg font-bold tabular-nums text-[var(--brand-primary)]">
                {formatCurrency(combo.price)}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                {combo.items?.length ?? 0} included item(s)
              </p>
            </div>
          ))}
        </div>
      )}

      <SideDrawer open={groupOpen} onOpenChange={setGroupOpen} title="Create Modifier Group">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createGroupMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="mg-name" className="block text-sm font-medium">
              Group Name *
            </label>
            <Input
              id="mg-name"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Extra Cheese / Spice Level"
              className="mt-1"
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isRequired}
              onChange={(e) => setIsRequired(e.target.checked)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            Required selection on POS
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setGroupOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createGroupMutation.isPending}>
              Create Group
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer open={comboOpen} onOpenChange={setComboOpen} title="Create Combo Meal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createComboMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="cb-name" className="block text-sm font-medium">
              Combo Name *
            </label>
            <Input
              id="cb-name"
              required
              value={comboName}
              onChange={(e) => setComboName(e.target.value)}
              placeholder="Executive Thali Combo"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="cb-price" className="block text-sm font-medium">
              Combo Price (INR) *
            </label>
            <Input
              id="cb-price"
              required
              value={comboPrice}
              onChange={(e) => setComboPrice(e.target.value)}
              className="mt-1 tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="cb-item" className="block text-sm font-medium">
              Primary Item *
            </label>
            <select
              id="cb-item"
              required
              value={comboItemId}
              onChange={(e) => setComboItemId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select menu item...</option>
              {(itemsQuery.data?.items ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setComboOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createComboMutation.isPending}>
              Create Combo
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
