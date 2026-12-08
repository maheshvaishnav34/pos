import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, Plus, UserCheck, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { tablesApi, type ReservationRecord } from '../api/tables.api.js';

export function ReservationsPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.RESERVATIONS_MANAGE);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<'reservations' | 'waitlist'>('reservations');
  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [partySize, setPartySize] = useState('4');
  const [reservedAt, setReservedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [tableId, setTableId] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.tables.reservations(outletId, { page })
      : ['tables', 'reservations'],
    queryFn: () => tablesApi.listReservations(outletId!, { page, limit: 20 }),
    enabled: Boolean(outletId && activeTab === 'reservations'),
  });

  const waitlistQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.waitlist(outletId) : ['tables', 'waitlist'],
    queryFn: () => tablesApi.listWaitlist(outletId!),
    enabled: Boolean(outletId && activeTab === 'waitlist'),
  });

  const tablesQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.list(outletId) : ['tables', 'list'],
    queryFn: () => tablesApi.listTables(outletId!),
    enabled: Boolean(outletId && drawerOpen),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      tablesApi.createReservation(outletId!, {
        guestName: guestName.trim(),
        guestPhone: guestPhone.trim(),
        partySize: Math.max(1, Number(partySize) || 2),
        reservedAt: new Date(reservedAt).toISOString(),
        tableId: tableId || undefined,
        specialRequests: specialRequests.trim() || undefined,
      }),
    onSuccess: async () => {
      setDrawerOpen(false);
      setGuestName('');
      setGuestPhone('');
      setSpecialRequests('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success('Reservation booked');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const transitionMutation = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: 'confirm' | 'seat' | 'complete' | 'cancel' | 'no-show';
    }) => tablesApi.transitionReservation(outletId!, id, action),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success('Reservation updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<ReservationRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'guest',
        header: 'Guest',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.guestName}</p>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.guestPhone}</p>
          </div>
        ),
      },
      {
        id: 'party',
        header: 'Party / Table',
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.partySize} guests • {row.original.table?.tableNumber ?? 'Unassigned'}
          </span>
        ),
      },
      {
        id: 'time',
        header: 'Reserved Time',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {formatInTimezone(row.original.reservedAt)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManage ? (
            <div className="flex justify-end gap-1">
              {row.original.status === 'PENDING' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    transitionMutation.mutate({ id: row.original.id, action: 'confirm' })
                  }
                >
                  <Check className="size-3.5" aria-hidden="true" />
                  Confirm
                </Button>
              ) : null}
              {row.original.status === 'CONFIRMED' ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => transitionMutation.mutate({ id: row.original.id, action: 'seat' })}
                >
                  <UserCheck className="size-3.5" aria-hidden="true" />
                  Seat
                </Button>
              ) : null}
              {row.original.status === 'PENDING' || row.original.status === 'CONFIRMED' ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-[var(--status-danger)]"
                  onClick={() =>
                    transitionMutation.mutate({ id: row.original.id, action: 'cancel' })
                  }
                >
                  <XCircle className="size-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          ) : null,
      },
    ],
    [canManage, transitionMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Table Reservations & Waitlist"
          description="Advance bookings and seating."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Reservations" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Table Reservations & Waitlist"
        description="Book tables, confirm arrivals, seat parties, and track no-shows."
        actions={
          canManage ? (
            <Button type="button" onClick={() => setDrawerOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Reservation
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'reservations' ? 'default' : 'outline'}
          onClick={() => setActiveTab('reservations')}
        >
          Scheduled Reservations
        </Button>
        <Button
          type="button"
          size="sm"
          variant={activeTab === 'waitlist' ? 'default' : 'outline'}
          onClick={() => setActiveTab('waitlist')}
        >
          Walk-In Waitlist ({waitlistQuery.data?.length ?? 0})
        </Button>
      </div>

      {activeTab === 'waitlist' ? (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(waitlistQuery.data ?? []).length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center text-sm text-[var(--ink-muted)]">
              Walk-in waitlist is currently empty.
            </div>
          ) : (
            (waitlistQuery.data ?? []).map((entry, idx) => (
              <div
                key={entry.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[var(--ink-primary)]">
                        #{idx + 1} • {entry.guestName}
                      </p>
                      <p className="text-xs text-[var(--ink-muted)]">{entry.guestPhone}</p>
                    </div>
                    <StatusBadge status={entry.status} />
                  </div>
                  <p className="mt-2 text-xs text-[var(--ink-secondary)]">
                    Party of <strong>{entry.partySize}</strong> • Est. wait ~{(idx + 1) * 10} min
                  </p>
                </div>
                {canManage ? (
                  <div className="mt-4 flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <Button
                      type="button"
                      size="sm"
                      disabled={transitionMutation.isPending}
                      onClick={() => transitionMutation.mutate({ id: entry.id, action: 'seat' })}
                    >
                      <UserCheck className="size-3.5" aria-hidden="true" />
                      Seat Guest
                    </Button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : (
        <DataTable
          caption="Outlet reservations"
          columns={columns}
          data={query.data?.items ?? []}
          meta={query.data?.meta}
          isLoading={query.isLoading}
          onPageChange={setPage}
          emptyTitle="No reservations yet"
          emptyDescription="Create a reservation to hold tables for upcoming guests."
        />
      )}

      <SideDrawer open={drawerOpen} onOpenChange={setDrawerOpen} title="Book Table Reservation">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-name" className="block text-sm font-medium">
                Guest Name *
              </label>
              <Input
                id="res-name"
                required
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="res-phone" className="block text-sm font-medium">
                Phone *
              </label>
              <Input
                id="res-phone"
                required
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="res-size" className="block text-sm font-medium">
                Party Size *
              </label>
              <Input
                id="res-size"
                type="number"
                min={1}
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="res-time" className="block text-sm font-medium">
                Date & Time *
              </label>
              <Input
                id="res-time"
                type="datetime-local"
                required
                value={reservedAt}
                onChange={(e) => setReservedAt(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <label htmlFor="res-table" className="block text-sm font-medium">
              Assign Table (Optional)
            </label>
            <select
              id="res-table"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Assign on arrival</option>
              {(tablesQuery.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tableNumber} ({t.capacity} seats)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="res-notes" className="block text-sm font-medium">
              Special Requests
            </label>
            <Input
              id="res-notes"
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
              placeholder="Birthday table / window seat"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Book Reservation
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
