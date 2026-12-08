import { DataTable } from '@/components/shared/DataTable.js';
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
import type { MenuDayOfWeek, MenuScheduleType } from '@/types/menu.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { menuApi, type MenuScheduleRecord } from '../api/menu.api.js';

const ALL_DAYS: MenuDayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

export function PricingSchedulesPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.MENU_PRICING_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [name, setName] = useState('');
  const [scheduleType, setScheduleType] = useState<MenuScheduleType>('AVAILABILITY');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('19:00');
  const [daysOfWeek, setDaysOfWeek] = useState<MenuDayOfWeek[]>([...ALL_DAYS]);

  const [priceDrawer, setPriceDrawer] = useState(false);
  const [menuItemId, setMenuItemId] = useState('');
  const [channelId, setChannelId] = useState('');
  const [price, setPrice] = useState('');

  const schedulesQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.schedules({ businessId }) : ['menu', 'schedules'],
    queryFn: () => menuApi.listSchedules(businessId!),
    enabled: Boolean(businessId),
  });

  const itemsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.items({ businessId, limit: 100 }) : ['menu', 'items'],
    queryFn: () => menuApi.listItems(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && priceDrawer),
  });

  const channelsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.channels(businessId) : ['menu', 'channels'],
    queryFn: () => menuApi.listChannels(businessId!),
    enabled: Boolean(businessId && priceDrawer),
  });

  const createScheduleMutation = useMutation({
    mutationFn: () =>
      menuApi.createSchedule({
        businessId: businessId!,
        name: name.trim(),
        scheduleType,
        daysOfWeek,
        startTime,
        endTime,
      }),
    onSuccess: async () => {
      setDrawerOpen(false);
      setName('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Menu schedule created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteScheduleMutation = useMutation({
    mutationFn: (id: string) => menuApi.deleteSchedule(id, businessId!),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Schedule deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createPriceMutation = useMutation({
    mutationFn: () =>
      menuApi.createPriceRule({
        businessId: businessId!,
        menuItemId,
        channelId: channelId || undefined,
        price: price.trim(),
      }),
    onSuccess: async () => {
      setPriceDrawer(false);
      setPrice('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Channel price override saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<MenuScheduleRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Schedule',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.name}</p>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.scheduleType}</p>
          </div>
        ),
      },
      {
        id: 'window',
        header: 'Time Window',
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {row.original.startTime} – {row.original.endTime}
          </span>
        ),
      },
      {
        id: 'days',
        header: 'Days',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {row.original.daysOfWeek.map((d) => d.slice(0, 3)).join(', ')}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManage ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                aria-label="Delete schedule"
                onClick={() => deleteScheduleMutation.mutate(row.original.id)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage, deleteScheduleMutation],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Pricing & Schedules"
          description="Happy hours, day-parting & channel pricing."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Pricing & Schedules" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pricing & Time-Slot Schedules"
        description="Configure breakfast/lunch/happy-hour availability windows and channel-specific item pricing."
        actions={
          canManage ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setPriceDrawer(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Channel Price Override
              </Button>
              <Button type="button" onClick={() => setDrawerOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                New Schedule
              </Button>
            </div>
          ) : null
        }
      />

      <DataTable
        caption="Menu schedules"
        columns={columns}
        data={schedulesQuery.data ?? []}
        isLoading={schedulesQuery.isLoading}
        emptyTitle="No menu schedules configured"
        emptyDescription="Add time slots like Breakfast, Lunch Buffet, or Happy Hour."
      />

      <SideDrawer open={drawerOpen} onOpenChange={setDrawerOpen} title="Create Menu Schedule">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createScheduleMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sch-name" className="block text-sm font-medium">
              Schedule Name *
            </label>
            <Input
              id="sch-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Happy Hour 4–7 PM"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="sch-type" className="block text-sm font-medium">
                Type
              </label>
              <select
                id="sch-type"
                value={scheduleType}
                onChange={(e) => setScheduleType(e.target.value as MenuScheduleType)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-2 text-sm"
              >
                <option value="AVAILABILITY">Availability</option>
                <option value="PRICING">Pricing</option>
              </select>
            </div>
            <div>
              <label htmlFor="sch-start" className="block text-sm font-medium">
                Start (HH:MM)
              </label>
              <Input
                id="sch-start"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>
            <div>
              <label htmlFor="sch-end" className="block text-sm font-medium">
                End (HH:MM)
              </label>
              <Input
                id="sch-end"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {ALL_DAYS.map((day) => {
              const checked = daysOfWeek.includes(day);
              return (
                <label key={day} className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setDaysOfWeek((prev) =>
                        e.target.checked ? [...prev, day] : prev.filter((d) => d !== day),
                      )
                    }
                  />
                  {day.slice(0, 3)}
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createScheduleMutation.isPending}>
              Create Schedule
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={priceDrawer}
        onOpenChange={setPriceDrawer}
        title="Add Channel Price Override"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createPriceMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="pr-item" className="block text-sm font-medium">
              Menu Item *
            </label>
            <select
              id="pr-item"
              required
              value={menuItemId}
              onChange={(e) => setMenuItemId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select item...</option>
              {(itemsQuery.data?.items ?? []).map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} (Base: {i.basePrice})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pr-chan" className="block text-sm font-medium">
              Channel (Optional)
            </label>
            <select
              id="pr-chan"
              value={channelId}
              onChange={(e) => setChannelId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">All / Business Default</option>
              {(channelsQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.channelType})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pr-amt" className="block text-sm font-medium">
              Override Price (INR) *
            </label>
            <Input
              id="pr-amt"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="299.00"
              className="mt-1 tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPriceDrawer(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createPriceMutation.isPending}>
              Save Price
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
