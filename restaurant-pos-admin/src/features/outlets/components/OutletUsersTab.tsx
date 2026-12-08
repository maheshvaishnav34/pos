import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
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
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { User } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Building2, CheckSquare, Search, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { outletsApi } from '../api/outlets.api.js';

export interface OutletUsersTabProps {
  outletId: string;
  businessId: string;
}

export function OutletUsersTab({ outletId, businessId }: OutletUsersTabProps) {
  const currentUser = useAuthStore((s) => s.user);
  const canManageUsers = hasPermission(currentUser, PERMISSIONS.USERS_MANAGE);
  const canViewOutlets = hasPermission(currentUser, PERMISSIONS.OUTLETS_VIEW);
  const queryClient = useQueryClient();
  const baseId = useId();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [manualUserId, setManualUserId] = useState('');
  const [removeTarget, setRemoveTarget] = useState<User | null>(null);
  const [multiAccessUser, setMultiAccessUser] = useState<User | null>(null);
  const [selectedMultiOutletIds, setSelectedMultiOutletIds] = useState<string[]>([]);

  const usersQuery = useQuery({
    queryKey: queryKeys.outlets.users(outletId, {
      page,
      limit: DEFAULT_PAGINATION_LIMIT,
      search: search.trim() || undefined,
    }),
    queryFn: () =>
      outletsApi.listUsers(outletId, {
        page,
        limit: DEFAULT_PAGINATION_LIMIT,
        search: search.trim() || undefined,
      }),
    enabled: canManageUsers,
  });

  const allUsersQuery = useQuery({
    queryKey: queryKeys.users.list({ scope: 'assign-outlet', outletId }),
    queryFn: () => outletsApi.searchSystemUsers(),
    enabled: canManageUsers,
    staleTime: 30_000,
  });

  const businessOutletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({ businessId, scope: 'multi-assign', limit: 100 }),
    queryFn: () => outletsApi.listByBusiness(businessId, { limit: 100 }),
    enabled: Boolean(multiAccessUser) && canViewOutlets,
  });

  const userOutletsQuery = useQuery({
    queryKey: ['users', multiAccessUser?.id ?? '', 'outlets'] as const,
    queryFn: () => outletsApi.getUserOutlets(multiAccessUser!.id),
    enabled: Boolean(multiAccessUser) && canManageUsers,
  });

  useEffect(() => {
    if (userOutletsQuery.data) {
      setSelectedMultiOutletIds(
        userOutletsQuery.data.outlets
          .filter((item) => item.assignmentActive)
          .map((item) => item.outletId),
      );
    }
  }, [userOutletsQuery.data]);

  const assignMutation = useMutation({
    mutationFn: (userId: string) => outletsApi.assignUser(outletId, userId),
    onSuccess: async () => {
      setSelectedUserId('');
      setManualUserId('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.outlets.users(outletId) });
      toast.success('User assigned to outlet');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => outletsApi.removeUser(outletId, userId),
    onSuccess: async () => {
      setRemoveTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.outlets.users(outletId) });
      toast.success('User removed from outlet');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const syncMultiOutletsMutation = useMutation({
    mutationFn: ({ userId, outletIds }: { userId: string; outletIds: string[] }) =>
      outletsApi.assignMultipleOutlets(userId, outletIds),
    onSuccess: async () => {
      setMultiAccessUser(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
      ]);
      toast.success('Multi-outlet access synced');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const assignedIds = useMemo(
    () => new Set((usersQuery.data?.items ?? []).map((u) => u.id)),
    [usersQuery.data],
  );

  const candidateUsers = useMemo(
    () => (allUsersQuery.data?.items ?? []).filter((u) => !assignedIds.has(u.id)),
    [allUsersQuery.data, assignedIds],
  );

  const columns: ColumnDef<User, unknown>[] = useMemo(
    () => [
      {
        id: 'user',
        header: 'Assigned User',
        cell: ({ row }) => (
          <div>
            <div className="font-medium text-[var(--ink-primary)]">{row.original.name}</div>
            <div className="text-xs text-[var(--ink-muted)]">
              {row.original.email} (@{row.original.username})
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
              row.original.roles.slice(0, 3).map((r) => (
                <Badge key={`${r.roleId}-${r.outletId ?? 'global'}`} variant="secondary">
                  {r.name}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-[var(--ink-muted)]">No scoped role</span>
            )}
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
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedMultiOutletIds([]);
                setMultiAccessUser(row.original);
              }}
            >
              <Building2 className="size-3.5" aria-hidden="true" />
              Multi-Outlet Access
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove ${row.original.name} from outlet`}
              onClick={() => setRemoveTarget(row.original)}
              className="text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Remove
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  if (!canManageUsers) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-[var(--ink-secondary)]">
          <code>users.manage</code> permission is required to view or manage outlet user access.
        </CardContent>
      </Card>
    );
  }

  const targetUserId = manualUserId.trim() || selectedUserId;

  const toggleOutletSelection = (id: string) => {
    setSelectedMultiOutletIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Assign User to Outlet</CardTitle>
          <CardDescription>
            Grant a system user operational access to this restaurant branch.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!targetUserId) return;
              assignMutation.mutate(targetUserId);
            }}
            className="grid grid-cols-1 items-end gap-4 md:grid-cols-12"
          >
            <div className="md:col-span-6">
              <label
                htmlFor={`${baseId}-pick-user`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Select Existing User
              </label>
              <Select
                value={selectedUserId}
                onValueChange={(value) => {
                  setSelectedUserId(value);
                  setManualUserId('');
                }}
              >
                <SelectTrigger id={`${baseId}-pick-user`}>
                  <SelectValue placeholder="Choose a user..." />
                </SelectTrigger>
                <SelectContent>
                  {candidateUsers.map((candidate) => (
                    <SelectItem key={candidate.id} value={candidate.id}>
                      {candidate.name} ({candidate.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor={`${baseId}-manual-uuid`}
                className="mb-1.5 block text-sm font-medium text-[var(--ink-primary)]"
              >
                Or User UUID
              </label>
              <Input
                id={`${baseId}-manual-uuid`}
                value={manualUserId}
                onChange={(e) => setManualUserId(e.target.value)}
                placeholder="Paste user UUID"
              />
            </div>

            <div className="md:col-span-2">
              <Button
                type="submit"
                className="w-full"
                disabled={!targetUserId || assignMutation.isPending}
              >
                <UserPlus className="size-4" aria-hidden="true" />
                {assignMutation.isPending ? 'Assigning...' : 'Assign User'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="relative w-full max-w-sm">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
          aria-hidden="true"
        />
        <Input
          aria-label="Search assigned outlet users"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search assigned users..."
          className="pl-9"
        />
      </div>

      <DataTable
        caption="Users assigned to this outlet"
        columns={columns}
        data={usersQuery.data?.items ?? []}
        meta={usersQuery.data?.meta}
        isLoading={usersQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No users assigned to this outlet"
        emptyDescription="Assign a user above or grant multi-outlet access."
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title="Remove User from Outlet"
        description={
          removeTarget
            ? `Remove ${removeTarget.name} from this outlet? They will lose operational access for this branch.`
            : ''
        }
        variant="destructive"
        confirmLabel="Remove User"
        isLoading={removeMutation.isPending}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget.id);
        }}
      />

      <SideDrawer
        open={Boolean(multiAccessUser)}
        onOpenChange={(open) => {
          if (!open) setMultiAccessUser(null);
        }}
        size="md"
        title={
          multiAccessUser ? `Multi-Outlet Access — ${multiAccessUser.name}` : 'Multi-Outlet Access'
        }
        description="Select one or more outlets to assign to this user at once."
        isBusy={syncMultiOutletsMutation.isPending}
      >
        <div className="space-y-4">
          {userOutletsQuery.isLoading || businessOutletsQuery.isLoading ? (
            <div className="space-y-2">
              <div className="h-10 w-full animate-pulse rounded bg-[var(--surface-muted)]" />
              <div className="h-10 w-full animate-pulse rounded bg-[var(--surface-muted)]" />
            </div>
          ) : (
            <div className="space-y-2">
              {(businessOutletsQuery.data?.items ?? []).map((item) => {
                const checked = selectedMultiOutletIds.includes(item.id);
                return (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2.5 hover:bg-[var(--surface-muted)]/60"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOutletSelection(item.id)}
                        className="size-4 accent-[var(--brand-primary)]"
                      />
                      <div>
                        <div className="text-sm font-medium text-[var(--ink-primary)]">
                          {item.outletName}
                        </div>
                        <div className="text-xs text-[var(--ink-muted)]">
                          <code>{item.outletCode}</code>
                          {item.city ? ` • ${item.city}` : ''}
                        </div>
                      </div>
                    </div>
                    <StatusBadge status={item.status} />
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={syncMultiOutletsMutation.isPending}
              onClick={() => setMultiAccessUser(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={
                !multiAccessUser ||
                selectedMultiOutletIds.length === 0 ||
                syncMultiOutletsMutation.isPending
              }
              onClick={() => {
                if (!multiAccessUser) return;
                syncMultiOutletsMutation.mutate({
                  userId: multiAccessUser.id,
                  outletIds: selectedMultiOutletIds,
                });
              }}
            >
              <CheckSquare className="size-4" aria-hidden="true" />
              {syncMultiOutletsMutation.isPending
                ? 'Saving Access...'
                : `Assign ${selectedMultiOutletIds.length} Outlet(s)`}
            </Button>
          </div>
        </div>
      </SideDrawer>
    </div>
  );
}
