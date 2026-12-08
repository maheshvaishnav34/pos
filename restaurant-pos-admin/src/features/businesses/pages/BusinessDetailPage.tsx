import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { OutletFormDrawer } from '@/features/outlets/components/OutletFormDrawer.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { BusinessStatus } from '@/types/auth.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowLeft,
  Globe,
  MapPin,
  Pencil,
  Plus,
  ShieldAlert,
  Store,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { businessesApi } from '../api/businesses.api.js';
import { BusinessFormDrawer } from '../components/BusinessFormDrawer.js';
import { BusinessSettingsForm } from '../components/BusinessSettingsForm.js';
import { BusinessUsersTab } from '../components/BusinessUsersTab.js';

export function BusinessDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const canManageBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_MANAGE);
  const canViewOutlets = hasPermission(user, PERMISSIONS.OUTLETS_VIEW);
  const canManageOutlets = hasPermission(user, PERMISSIONS.OUTLETS_MANAGE);
  const canManageUsers = hasPermission(user, PERMISSIONS.USERS_MANAGE);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('overview');
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [outletDrawerOpen, setOutletDrawerOpen] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<BusinessStatus | null>(null);
  const [outletsPage, setOutletsPage] = useState(1);

  const businessQuery = useQuery({
    queryKey: queryKeys.businesses.detail(id),
    queryFn: () => businessesApi.getById(id),
    enabled: Boolean(id),
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({ businessId: id, page: outletsPage, limit: 10 }),
    queryFn: () => outletsApi.listByBusiness(id, { page: outletsPage, limit: 10 }),
    enabled: Boolean(id) && canViewOutlets,
  });

  const statusMutation = useMutation({
    mutationFn: (status: BusinessStatus) => businessesApi.updateStatus(id, status),
    onSuccess: async (updated) => {
      setPendingStatus(null);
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

  const outletColumns: ColumnDef<Outlet, unknown>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Outlet Name',
        cell: ({ row }) => (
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
        ),
      },
      {
        id: 'city',
        header: 'City',
        cell: ({ row }) => (
          <span className="text-sm text-[var(--ink-secondary)]">
            {[row.original.city, row.original.state].filter(Boolean).join(', ') || '—'}
          </span>
        ),
      },
      {
        id: 'hours',
        header: 'Hours',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {row.original.openingTime && row.original.closingTime
              ? `${row.original.openingTime} – ${row.original.closingTime}`
              : '—'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
    ],
    [],
  );

  if (businessQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded bg-[var(--surface-muted)]" />
        <div className="h-44 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (businessQuery.isError || !businessQuery.data) {
    const message = businessQuery.error
      ? parseApiError(businessQuery.error).message
      : 'Business not found.';
    return (
      <div className="space-y-4">
        <Link
          to="/businesses"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Businesses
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

  const business = businessQuery.data;

  return (
    <div className="space-y-6">
      <Link
        to="/businesses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Businesses
      </Link>

      <PageHeader
        title={business.businessName}
        description={`${business.legalName ? `${business.legalName} • ` : ''}Code: ${business.businessCode}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={business.status} />
            {canManageBusinesses ? (
              <>
                <Button type="button" variant="outline" onClick={() => setEditDrawerOpen(true)}>
                  <Pencil className="size-4" aria-hidden="true" />
                  Edit Business
                </Button>
                {business.status !== 'ACTIVE' ? (
                  <Button type="button" onClick={() => setPendingStatus('ACTIVE')}>
                    Activate Business
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setPendingStatus('SUSPENDED')}
                  >
                    <ShieldAlert className="size-4" aria-hidden="true" />
                    Suspend Business
                  </Button>
                )}
              </>
            ) : null}
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} activationMode="manual">
        <TabsList aria-label="Business management sections">
          <TabsTrigger value="overview">Overview & Outlets</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
          {canManageUsers ? <TabsTrigger value="users">Assigned Users</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Brand Profile</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Business Code
                  </span>
                  <p className="mt-1 font-mono font-semibold text-[var(--ink-primary)]">
                    {business.businessCode}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Business Type
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">{business.businessType ?? '—'}</p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Tax Registration Number
                  </span>
                  <p className="mt-1 text-[var(--ink-primary)]">
                    {business.taxRegistrationNumber ?? '—'}
                  </p>
                </div>
                <div>
                  <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                    Outlets Count
                  </span>
                  <p className="mt-1 font-semibold tabular-nums text-[var(--ink-primary)]">
                    {business.outletsCount ?? outletsQuery.data?.meta.total ?? 0}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Contact & Registered Address</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                      Email
                    </span>
                    <p className="mt-1 text-[var(--ink-primary)]">{business.email ?? '—'}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium uppercase text-[var(--ink-muted)]">
                      Phone
                    </span>
                    <p className="mt-1 text-[var(--ink-primary)]">{business.phone ?? '—'}</p>
                  </div>
                </div>
                {business.website ? (
                  <p className="flex items-center gap-1.5 text-[var(--ink-primary)]">
                    <Globe className="size-4 text-[var(--ink-muted)]" aria-hidden="true" />
                    <a
                      href={business.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--brand-primary)] hover:underline"
                    >
                      {business.website}
                    </a>
                  </p>
                ) : null}
                <p className="flex items-start gap-1.5 text-[var(--ink-primary)]">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-[var(--ink-muted)]"
                    aria-hidden="true"
                  />
                  <span>
                    {[
                      business.address,
                      business.city,
                      business.state,
                      business.country,
                      business.postalCode,
                    ]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </span>
                </p>
                <div className="text-xs text-[var(--ink-muted)]">
                  Updated {formatInTimezone(business.updatedAt)}
                </div>
              </CardContent>
            </Card>
          </div>

          {canViewOutlets ? (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-4">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Store className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
                    Business Outlets
                  </CardTitle>
                  <CardDescription>
                    Branches operating under {business.businessName}.
                  </CardDescription>
                </div>
                {canManageOutlets ? (
                  <Button type="button" size="sm" onClick={() => setOutletDrawerOpen(true)}>
                    <Plus className="size-4" aria-hidden="true" />
                    Add Outlet
                  </Button>
                ) : null}
              </CardHeader>
              <CardContent>
                <DataTable
                  caption="Outlets belonging to this business"
                  columns={outletColumns}
                  data={outletsQuery.data?.items ?? []}
                  meta={outletsQuery.data?.meta}
                  isLoading={outletsQuery.isLoading}
                  onPageChange={setOutletsPage}
                  emptyTitle="No outlets created yet"
                  emptyDescription="Add the first branch for this business to configure hours and staff access."
                />
              </CardContent>
            </Card>
          ) : null}
        </TabsContent>

        <TabsContent value="settings">
          <BusinessSettingsForm businessId={business.id} />
        </TabsContent>

        {canManageUsers ? (
          <TabsContent value="users">
            <BusinessUsersTab businessId={business.id} />
          </TabsContent>
        ) : null}
      </Tabs>

      <BusinessFormDrawer
        open={editDrawerOpen}
        onOpenChange={setEditDrawerOpen}
        business={business}
      />

      <OutletFormDrawer
        open={outletDrawerOpen}
        onOpenChange={setOutletDrawerOpen}
        lockedBusinessId={business.id}
      />

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onOpenChange={(open) => {
          if (!open) setPendingStatus(null);
        }}
        title={pendingStatus === 'SUSPENDED' ? 'Suspend Business?' : 'Activate Business?'}
        description={
          pendingStatus === 'SUSPENDED'
            ? `Suspending ${business.businessName} blocks operational access across its outlets.`
            : `Restore ${business.businessName} to ACTIVE status?`
        }
        variant={pendingStatus === 'SUSPENDED' ? 'destructive' : 'default'}
        confirmLabel={pendingStatus === 'SUSPENDED' ? 'Suspend Business' : 'Activate'}
        isLoading={statusMutation.isPending}
        onConfirm={() => {
          if (pendingStatus) statusMutation.mutate(pendingStatus);
        }}
      />
    </div>
  );
}
