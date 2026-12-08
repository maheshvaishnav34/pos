import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { MenuChannelType } from '@/types/menu.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { menuApi } from '../api/menu.api.js';

export function ChannelsOutletMenuPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.MENU_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<MenuChannelType>('DINE_IN');

  const channelsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.channels(businessId) : ['menu', 'channels'],
    queryFn: () => menuApi.listChannels(businessId!),
    enabled: Boolean(businessId),
  });

  const outletMenuQuery = useQuery({
    queryKey: outletId ? queryKeys.menu.outletMenu(outletId, {}) : ['menu', 'outlet-menu'],
    queryFn: () => menuApi.getOutletMenu(outletId!),
    enabled: Boolean(outletId),
  });

  const createChannelMutation = useMutation({
    mutationFn: () =>
      menuApi.createChannel({
        businessId: businessId!,
        name: name.trim(),
        channelType,
      }),
    onSuccess: async () => {
      setDrawerOpen(false);
      setName('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Menu channel created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Channels & Outlet Menus"
          description="Dine-In, Takeaway, Delivery, QR & Aggregator menus."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Channels" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Channels & Outlet Menus"
        description="Separate Dine-In, Takeaway, Delivery, QR Ordering, Website, and Aggregator catalogs."
        actions={
          canManage ? (
            <Button type="button" onClick={() => setDrawerOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Add Channel
            </Button>
          ) : null
        }
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {(channelsQuery.data ?? []).map((ch) => (
          <div
            key={ch.id}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase text-[var(--brand-primary)]">
                  {ch.channelType.replace(/_/g, ' ')}
                </p>
                <h3 className="mt-1 font-bold text-[var(--ink-primary)]">{ch.name}</h3>
              </div>
              <StatusBadge status={ch.status} />
            </div>
          </div>
        ))}
      </div>

      {outletId ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-sm">
          <h2 className="text-base font-bold text-[var(--ink-primary)]">
            Active Outlet Menu Snapshot
          </h2>
          <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
            {JSON.stringify(outletMenuQuery.data ?? {}, null, 2)}
          </pre>
        </div>
      ) : null}

      <SideDrawer open={drawerOpen} onOpenChange={setDrawerOpen} title="Create Menu Channel">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createChannelMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="ch-name" className="block text-sm font-medium">
              Channel Name *
            </label>
            <Input
              id="ch-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Zomato Delivery / QR Dine-In"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="ch-type" className="block text-sm font-medium">
              Channel Type
            </label>
            <select
              id="ch-type"
              value={channelType}
              onChange={(e) => setChannelType(e.target.value as MenuChannelType)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="DINE_IN">Dine-In</option>
              <option value="TAKEAWAY">Takeaway</option>
              <option value="DELIVERY">Delivery</option>
              <option value="QR_ORDERING">QR Ordering</option>
              <option value="WEBSITE">Website</option>
              <option value="AGGREGATOR">Aggregator</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createChannelMutation.isPending}>
              Create Channel
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
