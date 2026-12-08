import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { OutletStatus } from '@/types/auth.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, Clock, MapPin, Pencil, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { outletsApi } from '../api/outlets.api.js';
import { OutletFormDrawer } from '../components/OutletFormDrawer.js';
import { OutletSettingsForm } from '../components/OutletSettingsForm.js';
import { OutletUsersTab } from '../components/OutletUsersTab.js';

export function OutletDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const canViewBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_VIEW);
  const canManageOutlets = hasPermission(user, PERMISSIONS.OUTLETS_MANAGE);
  const canManageUsers = hasPermission(user, PERMISSIONS.USERS_MANAGE);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<OutletStatus | null>(null);

  const outletQuery = useQuery({
    queryKey: queryKeys.outlets.detail(id),
    queryFn: () => outletsApi.getById(id),
    enabled: Boolean(id),
  });

  const statusMutation = useMutation({
    mutationFn: (status: OutletStatus) => outletsApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setPendingStatus(null);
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

  if (outletQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="h-44 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (outletQuery.isError || !outletQuery.data) {
    const message = outletQuery.error
      ? parseApiError(outletQuery.error).message
      : 'Outlet not found.';
    return (
      <div className="space-y-4">
        <Link
          to="/outlets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Outlets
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

  const outlet = outletQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--ink-secondary)]">
        <Link
          to="/outlets"
          className="inline-flex items-center gap-1.5 font-medium hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Outlets
        </Link>
        {outlet.business ? (
          <>
            <span aria-hidden="true">/</span>
            {canViewBusinesses ? (
              <Link
                to={`/businesses/${outlet.business.id}`}
                className="font-medium hover:text-[var(--ink-primary)] hover:underline"
              >
                {outlet.business.businessName}
              </Link>
            ) : (
              <span>{outlet.business.businessName}</span>
            )}
          </>
        ) : null}
      </div>

      <PageHeader
        title={outlet.outletName}
        description={`Code: ${outlet.outletCode}${outlet.outletType ? ` • ${outlet.outletType}` : ''}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={outlet.status} />
            {canManageOutlets ? (
              <>
                <Button type="button" variant="outline" onClick={() => setEditDrawerOpen(true)}>
                  <Pencil className="size-4" aria-hidden="true" />
                  Edit Outlet
                </Button>
                {outlet.status !== 'ACTIVE' ? (
                  <Button type="button" onClick={() => setPendingStatus('ACTIVE')}>
                    Activate Outlet
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setPendingStatus('CLOSED')}
                  >
                    <ShieldAlert className="size-4" aria-hidden="true" />
                    Close Outlet
                  </Button>
                )}
              </>
            ) : null}
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual">
        <TabsList aria-label="Outlet management sections">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="settings">Settings & Hours</TabsTrigger>
          {canManageUsers ? <TabsTrigger value="users">Assigned Users</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Branch Identity & Schedule</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Outlet Code
                  </span>
                  <p className="mt-1 font-mono font-semibold text-[var(--ink-primary)]">
                    {outlet.outletCode}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Branch GSTIN
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">{outlet.gstin ?? '—'}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Operating Hours
                  </span>
                  <p className="mt-1 flex items-center gap-1.5 text-[var(--ink-primary)]">
                    <Clock className="size-4 text-[var(--ink-muted)]" aria-hidden="true" />
                    {outlet.openingTime && outlet.closingTime
                      ? `${outlet.openingTime} – ${outlet.closingTime}`
                      : 'Not configured'}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Timezone
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">{outlet.timezone ?? '—'}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contact & Address</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                      Email
                    </span>
                    <p className="mt-1 text-[var(--ink-primary)]">{outlet.email ?? '—'}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                      Phone
                    </span>
                    <p className="mt-1 text-[var(--ink-primary)]">{outlet.phone ?? '—'}</p>
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Location
                  </span>
                  <p className="mt-1 flex items-start gap-1.5 text-[var(--ink-primary)]">
                    <MapPin
                      className="mt-0.5 size-4 shrink-0 text-[var(--ink-muted)]"
                      aria-hidden="true"
                    />
                    <span>
                      {[
                        outlet.address,
                        outlet.city,
                        outlet.state,
                        outlet.country,
                        outlet.postalCode,
                      ]
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </span>
                  </p>
                </div>
                <div className="text-xs text-[var(--ink-muted)]">
                  Updated {formatInTimezone(outlet.updatedAt, outlet.timezone ?? 'Asia/Kolkata')}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="settings">
          <OutletSettingsForm outletId={outlet.id} />
        </TabsContent>

        {canManageUsers ? (
          <TabsContent value="users">
            <OutletUsersTab outletId={outlet.id} businessId={outlet.businessId} />
          </TabsContent>
        ) : null}
      </Tabs>

      <OutletFormDrawer open={editDrawerOpen} onOpenChange={setEditDrawerOpen} outlet={outlet} />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
        title={pendingStatus === 'CLOSED' ? 'Close Outlet?' : 'Activate Outlet?'}
        description={
          pendingStatus === 'CLOSED'
            ? `Closing ${outlet.outletName} disables operational POS access for this branch.`
            : `Restore ${outlet.outletName} to ACTIVE status?`
        }
        variant={pendingStatus === 'CLOSED' ? 'destructive' : 'default'}
        confirmLabel={pendingStatus === 'CLOSED' ? 'Close Outlet' : 'Activate'}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (pendingStatus) statusMutation.mutate(pendingStatus);
        }}
      />
    </div>
  );
}
