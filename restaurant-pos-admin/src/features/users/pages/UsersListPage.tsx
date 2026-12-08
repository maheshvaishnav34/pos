import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Badge } from '@/components/ui/badge.js';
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
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { UserStatus } from '@/types/auth.types.js';
import type { User } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { usersApi } from '../api/users.api.js';
import { UserFormDrawer } from '../components/UserFormDrawer.js';

const ALL_VALUE = '__ALL__';

export function UsersListPage() {
  const actor = useAuthStore((s) => s.user);
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const selectedOutletId = useTenantStore((s) => s.selectedOutletId);
  const canViewBusinesses = hasPermission(actor, PERMISSIONS.BUSINESSES_VIEW);
  const canViewOutlets = hasPermission(actor, PERMISSIONS.OUTLETS_VIEW);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(ALL_VALUE);
  const [businessFilter, setBusinessFilter] = useState<string>(selectedBusinessId ?? ALL_VALUE);
  const [outletFilter, setOutletFilter] = useState<string>(selectedOutletId ?? ALL_VALUE);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [statusTarget, setStatusTarget] = useState<{
    user: User;
    nextStatus: UserStatus;
  } | null>(null);

  useEffect(() => {
    setBusinessFilter(selectedBusinessId ?? ALL_VALUE);
    setOutletFilter(selectedOutletId ?? ALL_VALUE);
    setPage(1);
  }, [selectedBusinessId, selectedOutletId]);

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'users-filter', limit: 50 }),
    queryFn: () => businessesApi.list({ limit: 50 }),
    enabled: canViewBusinesses,
    staleTime: 60_000,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({
      scope: 'users-filter',
      businessId: businessFilter === ALL_VALUE ? undefined : businessFilter,
      limit: 100,
    }),
    queryFn: () =>
      outletsApi.list({
        businessId: businessFilter === ALL_VALUE ? undefined : businessFilter,
        limit: 100,
      }),
    enabled: canViewOutlets,
    staleTime: 60_000,
  });

  const queryFilter = useMemo(
    () => ({
      page,
      limit: DEFAULT_PAGINATION_LIMIT,
      search: search.trim() || undefined,
      status: statusFilter === ALL_VALUE ? undefined : (statusFilter as UserStatus),
      businessId: businessFilter === ALL_VALUE ? undefined : businessFilter,
      outletId: outletFilter === ALL_VALUE ? undefined : outletFilter,
    }),
    [page, search, statusFilter, businessFilter, outletFilter],
  );

  const usersQuery = useQuery({
    queryKey: queryKeys.users.list(queryFilter),
    queryFn: () => usersApi.list(queryFilter),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: UserStatus }) =>
      usersApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setStatusTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success(`${updated.name} status set to ${updated.status}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const handleResetFilters = () => {
    setSearch('');
    setStatusFilter(ALL_VALUE);
    setBusinessFilter(selectedBusinessId ?? ALL_VALUE);
    setOutletFilter(selectedOutletId ?? ALL_VALUE);
    setPage(1);
  };

  const columns: ColumnDef<User, unknown>[] = useMemo(
    () => [
      {
        id: 'identity',
        header: 'Staff Member',
        cell: ({ row }) => (
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]">
              <UserCheck className="size-4" aria-hidden="true" />
            </div>
            <div>
              <Link
                to={`/users/${row.original.id}`}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
              >
                {row.original.name}
              </Link>
              <div className="text-xs text-[var(--ink-muted)]">
                {row.original.email} (@{row.original.username})
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.length > 0 ? (
              row.original.roles.slice(0, 3).map((role, idx) => (
                <Badge
                  key={`${role.roleId}-${role.businessId ?? 'g'}-${role.outletId ?? idx}`}
                  variant="secondary"
                >
                  {role.name}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">Unassigned</span>
            )}
          </div>
        ),
      },
      {
        id: 'scope',
        header: 'Tenant Access',
        cell: ({ row }) => (
          <div className="text-xs text-[var(--ink-secondary)]">
            {row.original.businesses.length} business(es) • {row.original.outlets.length} outlet(s)
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'lastLogin',
        header: 'Last Login',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.lastLoginAt)}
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
                    aria-label={`Actions for ${item.name}`}
                  >
                    <MoreHorizontal className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={`/users/${item.id}`} className="flex items-center gap-2">
                      <Eye className="size-4" aria-hidden="true" />
                      View &amp; Manage Access
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      setEditingUser(item);
                      setDrawerOpen(true);
                    }}
                  >
                    <Pencil className="mr-2 size-4" aria-hidden="true" />
                    Edit User Profile
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  {item.status !== 'ACTIVE' ? (
                    <DropdownMenuItem
                      onSelect={() => setStatusTarget({ user: item, nextStatus: 'ACTIVE' })}
                    >
                      Activate User
                    </DropdownMenuItem>
                  ) : null}
                  {item.status !== 'INACTIVE' ? (
                    <DropdownMenuItem
                      onSelect={() => setStatusTarget({ user: item, nextStatus: 'INACTIVE' })}
                    >
                      Mark Inactive
                    </DropdownMenuItem>
                  ) : null}
                  {item.status !== 'SUSPENDED' ? (
                    <DropdownMenuItem
                      className="text-[var(--status-danger)]"
                      onSelect={() => setStatusTarget({ user: item, nextStatus: 'SUSPENDED' })}
                    >
                      <ShieldAlert className="mr-2 size-4" aria-hidden="true" />
                      Suspend User
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Staff Access"
        description="Provision staff accounts, assign scoped roles across businesses and outlets, and control login status."
        actions={
          <Button
            type="button"
            onClick={() => {
              setEditingUser(null);
              setDrawerOpen(true);
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add User
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search users"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or username..."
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
          <SelectTrigger aria-label="Filter by user status">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All Statuses</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
            <SelectItem value="SUSPENDED">Suspended</SelectItem>
          </SelectContent>
        </Select>

        {canViewBusinesses ? (
          <Select
            value={businessFilter}
            onValueChange={(value) => {
              setBusinessFilter(value);
              setOutletFilter(ALL_VALUE);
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

        <div className="flex items-center gap-2">
          {canViewOutlets ? (
            <Select
              value={outletFilter}
              onValueChange={(value) => {
                setOutletFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by outlet">
                <SelectValue placeholder="All Outlets" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_VALUE}>All Outlets</SelectItem>
                {(outletsQuery.data?.items ?? []).map((outlet) => (
                  <SelectItem key={outlet.id} value={outlet.id}>
                    {outlet.outletName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Reset filters"
            aria-label="Reset user filters"
            onClick={handleResetFilters}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <DataTable
        caption="Users directory"
        columns={columns}
        data={usersQuery.data?.items ?? []}
        meta={usersQuery.data?.meta}
        isLoading={usersQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No users found"
        emptyDescription="Create a staff account or relax your search filters."
      />

      <UserFormDrawer open={drawerOpen} onOpenChange={setDrawerOpen} userToEdit={editingUser} />

      <ConfirmDialog
        open={Boolean(statusTarget)}
        onOpenChange={(open) => {
          if (!open) setStatusTarget(null);
        }}
        title={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? 'Suspend Staff User?'
            : `Set User Status to ${statusTarget?.nextStatus ?? ''}`
        }
        description={
          statusTarget
            ? statusTarget.nextStatus === 'SUSPENDED'
              ? `Suspending ${statusTarget.user.name} immediately blocks authentication and revokes active POS/back-office access.`
              : `Update ${statusTarget.user.name} account status to ${statusTarget.nextStatus}?`
            : ''
        }
        variant={statusTarget?.nextStatus === 'SUSPENDED' ? 'destructive' : 'default'}
        confirmLabel={
          statusTarget?.nextStatus === 'SUSPENDED'
            ? 'Suspend User'
            : `Set ${statusTarget?.nextStatus ?? ''}`
        }
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (statusTarget) {
            statusMutation.mutate({
              id: statusTarget.user.id,
              status: statusTarget.nextStatus,
            });
          }
        }}
      />
    </div>
  );
}
