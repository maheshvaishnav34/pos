import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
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
import { Switch } from '@/components/ui/switch.js';
import { DEFAULT_PAGINATION_LIMIT } from '@/config/constants.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { User } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Crown, Search, Trash2, UserPlus } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { businessesApi } from '../api/businesses.api.js';

export interface BusinessUsersTabProps {
  businessId: string;
}

export function BusinessUsersTab({ businessId }: BusinessUsersTabProps) {
  const currentUser = useAuthStore((s) => s.user);
  const canManageUsers = hasPermission(currentUser, PERMISSIONS.USERS_MANAGE);
  const queryClient = useQueryClient();
  const baseId = useId();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [manualUserId, setManualUserId] = useState('');
  const [isOwner, setIsOwner] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<User | null>(null);

  const usersQuery = useQuery({
    queryKey: queryKeys.businesses.users(businessId, {
      page,
      limit: DEFAULT_PAGINATION_LIMIT,
      search: search.trim() || undefined,
    }),
    queryFn: () =>
      businessesApi.listUsers(businessId, {
        page,
        limit: DEFAULT_PAGINATION_LIMIT,
        search: search.trim() || undefined,
      }),
    enabled: canManageUsers,
  });

  const allUsersQuery = useQuery({
    queryKey: queryKeys.users.list({ scope: 'assign-business', businessId }),
    queryFn: () => businessesApi.searchSystemUsers(),
    enabled: canManageUsers,
    staleTime: 30_000,
  });

  const assignMutation = useMutation({
    mutationFn: ({ userId, owner }: { userId: string; owner: boolean }) =>
      businessesApi.assignUser(businessId, userId, owner),
    onSuccess: async () => {
      setSelectedUserId('');
      setManualUserId('');
      setIsOwner(false);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.businesses.users(businessId),
      });
      toast.success('User assigned to business');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => businessesApi.removeUser(businessId, userId),
    onSuccess: async () => {
      setRemoveTarget(null);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.businesses.users(businessId),
      });
      toast.success('User removed from business');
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
        header: 'Team Member',
        cell: ({ row }) => {
          const membership = row.original.businesses.find((b) => b.businessId === businessId);
          return (
            <div>
              <div className="flex items-center gap-2 font-medium text-[var(--ink-primary)]">
                <span>{row.original.name}</span>
                {membership?.isOwner ? (
                  <Badge variant="warning" className="gap-1">
                    <Crown className="size-3" aria-hidden="true" />
                    Owner
                  </Badge>
                ) : null}
              </div>
              <div className="text-xs text-[var(--ink-muted)]">
                {row.original.email} (@{row.original.username})
              </div>
            </div>
          );
        },
      },
      {
        id: 'roles',
        header: 'Roles',
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            {row.original.roles.length > 0 ? (
              row.original.roles.slice(0, 3).map((r) => (
                <Badge key={`${r.roleId}-${r.businessId ?? 'global'}`} variant="secondary">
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
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove ${row.original.name} from business`}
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
    [businessId],
  );

  if (!canManageUsers) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-[var(--ink-secondary)]">
          <code>users.manage</code> permission is required to view or manage business team
          memberships.
        </CardContent>
      </Card>
    );
  }

  const targetUserId = manualUserId.trim() || selectedUserId;

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Assign User to Business</CardTitle>
          <CardDescription>
            Grant a system user membership in this business and optionally designate business
            ownership.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!targetUserId) return;
              assignMutation.mutate({ userId: targetUserId, owner: isOwner });
            }}
            className="grid grid-cols-1 items-end gap-4 md:grid-cols-12"
          >
            <div className="md:col-span-5">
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

            <div className="md:col-span-3">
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

            <div className="flex min-h-9 items-center gap-2.5 md:col-span-2">
              <Switch
                id={`${baseId}-owner-switch`}
                checked={isOwner}
                onCheckedChange={setIsOwner}
              />
              <label
                htmlFor={`${baseId}-owner-switch`}
                className="cursor-pointer text-sm font-medium text-[var(--ink-primary)]"
              >
                Owner
              </label>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search assigned business users"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search assigned users..."
            className="pl-9"
          />
        </div>
      </div>

      <DataTable
        caption="Users assigned to this business"
        columns={columns}
        data={usersQuery.data?.items ?? []}
        meta={usersQuery.data?.meta}
        isLoading={usersQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No users assigned yet"
        emptyDescription="Assign an existing system user above to grant access to this business."
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title="Remove User from Business"
        description={
          removeTarget
            ? `Remove ${removeTarget.name} (${removeTarget.email}) from this business? Their scoped business access will be revoked.`
            : ''
        }
        variant="destructive"
        confirmLabel="Remove User"
        isLoading={removeMutation.isPending}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget.id);
        }}
      />
    </div>
  );
}
