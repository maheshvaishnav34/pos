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
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { BusinessStatus } from '@/types/auth.types.js';
import type { Business } from '@/types/business.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Building2,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { businessesApi } from '../api/businesses.api.js';
import { BusinessFormDrawer } from '../components/BusinessFormDrawer.js';

const ALL_STATUSES = '__ALL__';

export function BusinessesListPage() {
  const user = useAuthStore((s) => s.user);
  const canManageBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(ALL_STATUSES);
  const [businessTypeFilter, setBusinessTypeFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingBusiness, setEditingBusiness] = useState<Business | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    business: Business;
    nextStatus: BusinessStatus;
  } | null>(null);

  const queryFilter = useMemo(
    () => ({
      page,
      limit: DEFAULT_PAGINATION_LIMIT,
      search: search.trim() || undefined,
      status: statusFilter === ALL_STATUSES ? undefined : (statusFilter as BusinessStatus),
      businessType: businessTypeFilter.trim() || undefined,
      city: cityFilter.trim() || undefined,
    }),
    [page, search, statusFilter, businessTypeFilter, cityFilter],
  );

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list(queryFilter),
    queryFn: () => businessesApi.list(queryFilter),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: BusinessStatus }) =>
      businessesApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setStatusTarget(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.businesses.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all }),
      ]);
      toast.success(`${updated.businessName} marked as ${updated.status}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter(ALL_STATUSES);
    setBusinessTypeFilter('');
    setCityFilter('');
    setPage(1);
  };

  const columns: ColumnDef<Business, unknown>[] = useMemo(
    () => [
      {
        id: 'businessName',
        header: 'Business Brand',
        cell: ({ row }) => (
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
              <Building2 className="size-4" aria-hidden="true" />
            </div>
            <div>
              <Link
                to={`/businesses/${row.original.id}`}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
              >
                {row.original.businessName}
              </Link>
              <div className="text-xs text-[var(--ink-muted)]">
                <code>{row.original.businessCode}</code>
                {row.original.legalName ? ` • ${row.original.legalName}` : ''}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'typeAndTax',
        header: 'Type / Tax ID',
        cell: ({ row }) => (
          <div>
            <div className="text-sm text-[var(--ink-primary)]">
              {row.original.businessType ?? '—'}
            </div>
            <div className="text-xs text-[var(--ink-muted)]">
              {row.original.taxRegistrationNumber ?? 'No tax ID'}
            </div>
          </div>
        ),
      },
      {
        id: 'location',
        header: 'Location',
        cell: ({ row }) => (
          <span className="text-sm text-[var(--ink-secondary)]">
            {[row.original.city, row.original.country].filter(Boolean).join(', ') || '—'}
          </span>
        ),
      },
      {
        id: 'outlets',
        header: 'Outlets',
        cell: ({ row }) => (
          <span className="font-medium tabular-nums text-[var(--ink-primary)]">
            {row.original.outletsCount ?? 0}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'updatedAt',
        header: 'Updated',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.updatedAt)}
          </span>
        ),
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
                    aria-label={`Actions for ${item.businessName}`}
                  >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={`/businesses/${item.id}`} className="flex items-center gap-2">
                      <Eye className="size-4" aria-hidden="true" />
                      View Details
                    </Link>
                  </DropdownMenuItem>
                  {canManageBusinesses ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => {
                          setEditingBusiness(item);
                          setDrawerOpen(true);
                        }}
                      >
                        <Pencil className="mr-2 size-4" aria-hidden="true" />
                        Edit Business
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      {item.status !== 'ACTIVE' ? (
                        <DropdownMenuItem
                          onSelect={() => setStatusTarget({ business: item, nextStatus: 'ACTIVE' })}
                        >
                          Mark Active
                        </DropdownMenuItem>
                      ) : null}
                      {item.status !== 'INACTIVE' ? (
                        <DropdownMenuItem
                          onSelect={() =>
                            setStatusTarget({ business: item, nextStatus: 'INACTIVE' })
                          }
                        >
                          Mark Inactive
                        </DropdownMenuItem>
                      ) : null}
                      {item.status !== 'SUSPENDED' ? (
                        <DropdownMenuItem
                          className="text-[var(--status-danger)]"
                          onSelect={() =>
                            setStatusTarget({ business: item, nextStatus: 'SUSPENDED' })
                          }
                        >
                          <ShieldAlert className="mr-2 size-4" aria-hidden="true" />
                          Suspend Business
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
    [canManageBusinesses],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Businesses"
        description="Manage restaurant brands, tax profiles, status transitions, and multi-tenant settings."
        actions={
          canManageBusinesses ? (
            <Button
              type="button"
              onClick={() => {
                setEditingBusiness(null);
                setDrawerOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Business
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search businesses"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, code, legal name, email, city..."
            className="pl-9"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Filter by business status">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_STATUSES}>All Statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
          </SelectContent>
        </Select>

        <Input
          aria-label="Filter by business type"
          value={businessTypeFilter}
          onChange={(e) => {
            setBusinessTypeFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Type (e.g. RESTAURANT)"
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
            aria-label="Reset business filters"
            onClick={handleResetFilters}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <DataTable
        caption="Businesses directory"
        columns={columns}
        data={businessesQuery.data?.items ?? []}
        meta={businessesQuery.data?.meta}
        isLoading={businessesQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No businesses match your filters"
        emptyDescription="Create a new restaurant business or clear the search filters."
      />

      <BusinessFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        business={editingBusiness}
      />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? 'Suspend Business?'
            : `Change Business Status to ${statusTarget?.nextStatus ?? ''}`
        }
        description={
          statusTarget
            ? statusTarget.nextStatus === 'SUSPENDED'
              ? `Suspending ${statusTarget.business.businessName} blocks operational access across its outlets until reactivated.`
              : `Update ${statusTarget.business.businessName} status to ${statusTarget.nextStatus}?`
            : ''
        }
        variant={statusTarget?.nextStatus === 'SUSPENDED' ? 'destructive' : 'default'}
        confirmLabel={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? 'Suspend Business'
            : `Set ${statusTarget?.nextStatus ?? ''}`
        }
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (statusTarget) {
            statusMutation.mutate({
              id: statusTarget.business.id,
              status: statusTarget.nextStatus,
            });
          }
        }}
      />
    </div>
  );
}
