import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { toDecimalString } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { loyaltyApi } from '../api/loyalty.api.js';
import type { LoyaltyTier } from '../types/crm.types.js';

export function LoyaltyTiersPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.LOYALTY_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<LoyaltyTier | null>(null);
  const [name, setName] = useState('');
  const [minPoints, setMinPoints] = useState('500.00');
  const [multiplier, setMultiplier] = useState('1.50');
  const [isDefault, setIsDefault] = useState(false);

  const query = useQuery({
    queryKey: businessId ? queryKeys.crm.tiers(businessId) : ['crm', 'tiers', 'none'],
    queryFn: () => loyaltyApi.listTiers(businessId!),
    enabled: Boolean(businessId),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: name.trim(),
        minimumPoints: toDecimalString(minPoints),
        multiplier: toDecimalString(multiplier),
        isDefault,
      };
      if (editing) return loyaltyApi.updateTier(businessId!, editing.id, payload);
      return loyaltyApi.createTier(businessId!, payload);
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.tiers(businessId!) });
      toast.success(editing ? 'Loyalty tier updated' : 'Loyalty tier created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const openEditor = (tier: LoyaltyTier | null) => {
    setEditing(tier);
    setName(tier?.name ?? '');
    setMinPoints(tier?.minimumPoints ?? '500.00');
    setMultiplier(tier?.multiplier ?? '1.50');
    setIsDefault(tier?.isDefault ?? false);
    setDrawerOpen(true);
  };

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Loyalty Tiers" description="Configure customer membership rewards." />
        <TenantScopeRequiredNotice scope="business" moduleName="Loyalty Tiers" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loyalty Tiers & Rewards"
        description="Define membership point thresholds and earn multipliers across the business."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor(null)}>
              <Plus className="size-4" aria-hidden="true" />
              Add Tier
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {(query.data ?? []).map((tier) => (
          <div
            key={tier.id}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2">
                <Award className="size-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <h3 className="text-base font-bold">{tier.name}</h3>
              </div>
              {tier.isDefault ? <Badge variant="success">Default</Badge> : null}
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--surface-muted)] p-3 text-xs">
              <div>
                <p className="text-[var(--ink-muted)]">Min Points</p>
                <p className="font-bold tabular-nums">{tier.minimumPoints}</p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Multiplier</p>
                <p className="font-bold tabular-nums">{tier.multiplier}x</p>
              </div>
            </div>
            {canManage ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => openEditor(tier)}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit Tier
              </Button>
            ) : null}
          </div>
        ))}
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.name}` : 'New Loyalty Tier'}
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
            <label className="block text-sm font-medium">Tier Name *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="GOLD"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Minimum Points *</label>
              <Input
                value={minPoints}
                onChange={(e) => setMinPoints(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium">Multiplier *</label>
              <Input
                value={multiplier}
                onChange={(e) => setMultiplier(e.target.value)}
                required
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
            />
            Assign automatically as default tier for new customers
          </label>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              Save Tier
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
