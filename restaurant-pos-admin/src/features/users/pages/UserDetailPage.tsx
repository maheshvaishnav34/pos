import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { queryKeys } from '@/lib/query-keys.js';
import type { UserStatus } from '@/types/auth.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Building2, Pencil, ShieldAlert, Store } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { usersApi } from '../api/users.api.js';
import { ScopedRoleAssignmentsPanel } from '../components/ScopedRoleAssignmentsPanel.js';
import { UserFormDrawer } from '../components/UserFormDrawer.js';
import { UserOutletAccessPanel } from '../components/UserOutletAccessPanel.js';

export function UserDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('profile');
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<UserStatus | null>(null);

  const userQuery = useQuery({
    queryKey: queryKeys.users.detail(id),
    queryFn: () => usersApi.getById(id),
    enabled: Boolean(id),
  });

  const statusMutation = useMutation({
    mutationFn: (status: UserStatus) => usersApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setPendingStatus(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success(`${updated.name} marked as ${updated.status}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  if (userQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="h-44 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (userQuery.isError || !userQuery.data) {
    const message = userQuery.error ? parseApiError(userQuery.error).message : 'User not found.';
    return (
      <div className="space-y-4">
        <Link
          to="/users"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Users
        </Link>
        <Card>
          <CardContent className="flex items-center gap-3 p-6 text-sm text-[var(--status-danger)]">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  const targetUser = userQuery.data;

  return (
    <div className="space-y-6">
      <Link
        to="/users"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Users
      </Link>

      <PageHeader
        title={targetUser.name}
        description={`${targetUser.email} • @${targetUser.username}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={targetUser.status} />
            <Button type="button" variant="outline" onClick={() => setEditDrawerOpen(true)}>
              <Pencil className="size-4" aria-hidden="true" />
              Edit Profile
            </Button>
            {targetUser.status !== 'ACTIVE' ? (
              <Button type="button" onClick={() => setPendingStatus('ACTIVE')}>
                Activate User
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setPendingStatus('SUSPENDED')}
              >
                <ShieldAlert className="size-4" aria-hidden="true" />
                Suspend User
              </Button>
            )}
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual">
        <TabsList aria-label="User management sections">
          <TabsTrigger value="profile">Profile &amp; Access Summary</TabsTrigger>
          <TabsTrigger value="roles">Scoped Roles</TabsTrigger>
          <TabsTrigger value="outlets">Outlet Access</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Account Details</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Full Name
                  </span>
                  <p className="mt-1 font-medium text-[var(--ink-primary)]">{targetUser.name}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Username
                  </span>
                  <p className="mt-1 font-mono text-[var(--ink-primary)]">@{targetUser.username}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Email
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">{targetUser.email}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Phone
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">{targetUser.phone ?? '—'}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Last Login
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">
                    {formatInTimezone(targetUser.lastLoginAt)}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Created
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">
                    {formatInTimezone(targetUser.createdAt)}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Memberships &amp; Assigned Roles</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase text-[var(--ink-muted)]">
                    <Building2 className="size-3.5" aria-hidden="true" />
                    <span>Businesses ({targetUser.businesses.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {targetUser.businesses.length > 0 ? (
                      targetUser.businesses.map((b) => (
                        <Badge key={b.businessId} variant="secondary">
                          {b.businessName} {b.isOwner ? '(Owner)' : ''}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">None</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium uppercase text-[var(--ink-muted)]">
                    <Store className="size-3.5" aria-hidden="true" />
                    <span>Outlets ({targetUser.outlets.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {targetUser.outlets.length > 0 ? (
                      targetUser.outlets.map((o) => (
                        <Badge key={o.outletId} variant="secondary">
                          {o.outletName} ({o.outletCode})
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">None</span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Roles ({targetUser.roles.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {targetUser.roles.length > 0 ? (
                      targetUser.roles.map((r, idx) => (
                        <Badge
                          key={`${r.roleId}-${r.businessId ?? 'none'}-${r.outletId ?? idx}`}
                          variant="info"
                        >
                          {r.name} • {r.scope}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-[var(--ink-muted)]">No roles assigned</span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="roles">
          <ScopedRoleAssignmentsPanel user={targetUser} />
        </TabsContent>

        <TabsContent value="outlets">
          <UserOutletAccessPanel user={targetUser} />
        </TabsContent>
      </Tabs>

      <UserFormDrawer
        open={editDrawerOpen}
        onOpenChange={setEditDrawerOpen}
        userToEdit={targetUser}
      />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
        title={pendingStatus === 'SUSPENDED' ? 'Suspend User?' : 'Activate User?'}
        description={
          pendingStatus === 'SUSPENDED'
            ? `Suspending ${targetUser.name} immediately revokes login access.`
            : `Restore ${targetUser.name} to ACTIVE status?`
        }
        variant={pendingStatus === 'SUSPENDED' ? 'destructive' : 'default'}
        confirmLabel={pendingStatus === 'SUSPENDED' ? 'Suspend User' : 'Activate'}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (pendingStatus) statusMutation.mutate(pendingStatus);
        }}
      />
    </div>
  );
}
