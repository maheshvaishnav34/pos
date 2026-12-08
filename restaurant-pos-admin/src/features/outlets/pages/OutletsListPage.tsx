import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { DEFAULT_PAGINATION_LIMIT } from '@/config/constants.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { businessesApi } from '@/features/businesses/api/businesses.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { OutletStatus } from '@/types/auth.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Clock,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { outletsApi } from '../api/outlets.api.js';
import { OutletFormDrawer } from '../components/OutletFormDrawer.js';

const ALL_VALUE = '__ALL__';

export function OutletsListPage() {
  const user = useAuthStore((s) => s.user);
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const canViewBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_VIEW);
  const canManageOutlets = hasPermission(user, PERMISSIONS.OUTLETS_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [businessFilter, setBusinessFilter] = useState<string>(selectedBusinessId ?? ALL_VALUE);
  const [statusFilter, setStatusFilter] = useState<string>(ALL_VALUE);
  const [outletTypeFilter, setOutletTypeFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Outlet | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    outlet: Outlet;
    nextStatus: OutletStatus;
  } | null>(null);

  useEffect(() => {
    setBusinessFilter(selectedBusinessId ?? ALL_VALUE);
    setPage(1);
  }, [selectedBusinessId]);

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'outlets-filter', limit: 50 }),
    queryFn: () => businessesApi.list({ limit: 50 }),
    enabled: canViewBusinesses,
    staleTime: 60_000,
  });

  const activeBusinessId = businessFilter === ALL_VALUE ? undefined : businessFilter;

  const queryFilter = useMemo(
    () => ({
      page,
      limit: DEFAULT_PAGINATION_LIMIT,
      search: search.trim() || undefined,
      businessId: activeBusinessId,
      status: statusFilter === ALL_VALUE ? undefined : (statusFilter as OutletStatus),
      outletType: outletTypeFilter.trim() || undefined,
      city: cityFilter.trim() || undefined,
    }),
    [page, search, activeBusinessId, statusFilter, outletTypeFilter, cityFilter],
  );

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list(queryFilter),
    queryFn: () => outletsApi.list(queryFilter),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OutletStatus }) =>
      outletsApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setStatusTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(`${updated.outletName} marked as ${updated.status}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const handleResetFilters = () => {
    setSearch('');
    setBusinessFilter(selectedBusinessId ?? ALL_VALUE);
    setStatusFilter(ALL_VALUE);
    setOutletTypeFilter('');
    setCityFilter('');
    setPage(1);
  };

  const columns: ColumnDef<Outlet, unknown>[] = useMemo(
    () => [
      {
        id: 'outletName',
        header: 'Outlet',
        cell: ({ row }) => (
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
              <Store className="size-4" aria-hidden="true" />
            </div>
            <div>
              <Link
                to={`/outlets/${row.original.id}`}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
              >
                {row.original.outletName}
              </Link>
              <div className="text-xs text-[var(--ink-muted)]">
                <code>{row.original.outletCode}</code>
                {row.original.outletType ? ` • ${row.original.outletType}` : ''}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'business',
        header: 'Business',
        cell: ({ row }) => {
          const biz = row.original.business;
          if (!biz) {
            return <span className="text-xs text-[var(--ink-muted)]">—</span>;
          }
          return canViewBusinesses ? (
            <Link
              to={`/businesses/${biz.id}`}
              className="text-sm font-medium text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
            >
              {biz.businessName}
            </Link>
          ) : (
            <span className="text-sm text-[var(--ink-primary)]">{biz.businessName}</span>
          );
        },
      },
      {
        id: 'hours',
        header: 'Hours & Timezone',
        cell: ({ row }) => (
          <div>
            <div className="flex items-center gap-1 text-sm text-[var(--ink-primary)]">
              <Clock className="size-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
              <span>
                {row.original.openingTime && row.original.closingTime
                  ? `${row.original.openingTime} – ${row.original.closingTime}`
                  : 'Hours unset'}
              </span>
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              {row.original.timezone ?? 'Default timezone'}
            </div>
          </div>
        ),
      },
      {
        id: 'locationAndTax',
        header: 'City / GSTIN',
        cell: ({ row }) => (
          <div>
            <div className="text-sm text-[var(--ink-primary)]">
              {[row.original.city, row.original.state].filter(Boolean).join(', ') || '—'}
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              {row.original.gstin ?? 'No GSTIN'}
            </div>
          </div>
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
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Actions for ${item.outletName}`}
                  >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={`/outlets/${item.id}`} className="flex items-center gap-2">
                      <Eye className="size-4" aria-hidden="true" />
                      View Details
                    </Link>
                  </DropdownMenuItem>
                  {canManageOutlets ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditingOutlet(item);
                          setDrawerOpen(true);
                        }}
                      >
                        <Pencil className="mr-2 size-4" aria-hidden="true" />
                        Edit Outlet
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {item.status !== 'ACTIVE' ? (
                        <DropdownMenuItem
                          onSelect={() => setStatusTarget({ outlet: item, nextStatus: 'ACTIVE' })}
                        >
                          Mark Active
                        </DropdownMenuItem>
                      ) : null}
                      {item.status !== 'INACTIVE' ? (
                        <DropdownMenuItem
                          onSelect={() => setStatusTarget({ outlet: item, nextStatus: 'INACTIVE' })}
                        >
                          Mark Inactive
                        </DropdownMenuItem>
                      ) : null}
                      {item.status !== 'CLOSED' ? (
                        <DropdownMenuItem
                          className="text-[var(--status-danger)]"
                          onSelect={() => setStatusTarget({ outlet: item, nextStatus: 'CLOSED' })}
                        >
                          <ShieldAlert className="mr-2 size-4" aria-hidden="true" />
                          Close Outlet
                        </DropdownMenuItem>
                      ) : null}
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [canManageOutlets, canViewBusinesses],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outlets"
        description="Manage restaurant branches, cloud kitchens, opening hours, GSTIN, and staff access."
        actions={
          canManageOutlets ? (
            <Button
              type="button"
              onClick={() => {
                setEditingOutlet(null);
                setDrawerOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Outlet
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search outlets"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, code, city, GSTIN..."
            className="pl-9"
          />
        </div>

        {canViewBusinesses ? (
          <Select
            value={businessFilter}
            onValueChange={(value) => {
              setBusinessFilter(value);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filter by business">
              <SelectValue placeholder="All Businesses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_VALUE}>All Businesses</SelectItem>
              {(businessesQuery.data?.items ?? []).map((biz) => (
                <SelectItem key={biz.id} value={biz.id}>
                  {biz.businessName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <Select
          value={statusFilter}
          onValueChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by outlet status">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All Statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
            <SelectItem value="CLOSED">Closed</SelectItem>
          </SelectContent>
        </Select>

        <Input
          aria-label="Filter by outlet type"
          value={outletTypeFilter}
          onChange={(e) => {
            setOutletTypeFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Type (e.g. DINE_IN)"
        />

        <div className="flex items-center gap-2">
          <Input
            aria-label="Filter by city"
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setPage(1);
            }}
            placeholder="City"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Reset filters"
            aria-label="Reset outlet filters"
            onClick={handleResetFilters}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <DataTable
        caption="Outlets directory"
        columns={columns}
        data={outletsQuery.data?.items ?? []}
        meta={outletsQuery.data?.meta}
        isLoading={outletsQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No outlets found"
        emptyDescription="Create a branch under an active business or adjust your filter criteria."
      />

      <OutletFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        outlet={editingOutlet}
        lockedBusinessId={activeBusinessId}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.nextStatus === 'CLOSED'
            ? 'Close Outlet?'
            : `Change Outlet Status to ${statusTarget?.nextStatus ?? ''}`
        }
        description={
          statusTarget
            ? statusTarget.nextStatus === 'CLOSED'
              ? `Marking ${statusTarget.outlet.outletName} as CLOSED disables POS access and operational availability for this branch.`
              : `Update ${statusTarget.outlet.outletName} status to ${statusTarget.nextStatus}?`
            : ''
        }
        variant={statusTarget?.nextStatus === 'CLOSED' ? 'destructive' : 'default'}
        confirmLabel={
          statusTarget?.nextStatus === 'CLOSED'
            ? 'Close Outlet'
            : `Set ${statusTarget?.nextStatus ?? ''}`
        }
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (statusTarget) {
            statusMutation.mutate({
              id: statusTarget.outlet.id,
              status: statusTarget.nextStatus,
            });
          }
        }}
      />
    </div>
  );
}
