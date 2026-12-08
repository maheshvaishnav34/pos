import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Ban, Plus, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { platformApi } from '../api/platform.api.js';
import { SuspendTenantDialog } from '../components/SuspendTenantDialog.js';
import { TenantStatusBadge } from '../components/TenantStatusBadge.js';
import type { PlatformBusinessRecord } from '../types/platform.types.js';

export function TenantManagementPage() {
  const currentUser = useAuthStore((s) => s.user);
  const canAdmin = hasPermission(currentUser, PERMISSIONS.PLATFORM_ADMIN);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState<{
    business: PlatformBusinessRecord;
    action: 'suspend' | 'reactivate';
  } | null>(null);

  const [name, setName] = useState('');
  const [businessCode, setBusinessCode] = useState('');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');

  const query = useQuery({
    queryKey: queryKeys.platform.tenants({ page, search }),
    queryFn: () =>
      platformApi.listBusinesses({ page, limit: 20, search: search.trim() || undefined }),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      platformApi.createBusiness({
        name: name.trim(),
        businessCode: businessCode.trim().toUpperCase(),
        legalName: legalName.trim() || undefined,
        gstin: gstin.trim().toUpperCase() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      setName('');
      setBusinessCode('');
      setLegalName('');
      setGstin('');
      setEmail('');
      setPhone('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      toast.success('Tenant business created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const lifecycleMutation = useMutation({
    mutationFn: ({
      businessId,
      action,
      reason,
    }: {
      businessId: string;
      action: 'suspend' | 'reactivate';
      reason: string;
    }) =>
      action === 'suspend'
        ? platformApi.suspendBusiness(businessId, reason || undefined)
        : platformApi.reactivateBusiness(businessId, reason || undefined),
    onSuccess: async (_, vars) => {
      setSuspendTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      toast.success(
        vars.action === 'suspend' ? 'Tenant business suspended' : 'Tenant business reactivated',
      );
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<PlatformBusinessRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'business',
        header: 'Tenant Business',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.name}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              <code>{row.original.businessCode}</code>
              {row.original.email ? ` • ${row.original.email}` : ''}
            </p>
          </div>
        ),
      },
      {
        id: 'usage',
        header: 'Outlets / Users',
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-[var(--ink-secondary)]">
            {row.original._count?.outlets ?? 0} outlets • {row.original._count?.businessUsers ?? 0}{' '}
            users
          </span>
        ),
      },
      {
        id: 'gstin',
        header: 'GSTIN',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-[var(--ink-muted)]">
            {row.original.gstin || '—'}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <TenantStatusBadge
              isActive={row.original.isActive}
              isSuspended={row.original.isSuspended}
            />
            {row.original.suspensionReason ? (
              <p className="text-[11px] text-rose-600">{row.original.suspensionReason}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'createdAt',
        header: 'Onboarded',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canAdmin ? (
            <div className="flex justify-end gap-1">
              {row.original.isSuspended || !row.original.isActive ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSuspendTarget({ business: row.original, action: 'reactivate' })}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reactivate
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-[var(--status-danger)]"
                  onClick={() => setSuspendTarget({ business: row.original, action: 'suspend' })}
                >
                  <Ban className="size-3.5" aria-hidden="true" />
                  Suspend
                </Button>
              )}
            </div>
          ) : null,
      },
    ],
    [canAdmin],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Tenant Management"
        description="Super-admin console to provision businesses, monitor outlet/user counts, and suspend or reactivate tenants."
        actions={
          canAdmin ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Onboard Business
            </Button>
          ) : null
        }
      />

      <div className="max-w-sm">
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search tenant name, code or email..."
        />
      </div>

      <DataTable
        caption="Platform tenant businesses"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
        emptyTitle="No tenant businesses found"
        emptyDescription="Onboard a restaurant brand or relax your search filter."
      />

      <SideDrawer
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Onboard New Tenant Business"
        isBusy={createMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="tb-name" className="block text-sm font-medium">
              Brand / Business Name *
            </label>
            <Input
              id="tb-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Royal Masala Kitchen"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tb-code" className="block text-sm font-medium">
                Business Code *
              </label>
              <Input
                id="tb-code"
                required
                value={businessCode}
                onChange={(e) => setBusinessCode(e.target.value)}
                placeholder="RMK"
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label htmlFor="tb-gstin" className="block text-sm font-medium">
                GSTIN
              </label>
              <Input
                id="tb-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="24AABCS1429B1Z5"
                className="mt-1 uppercase"
              />
            </div>
          </div>
          <div>
            <label htmlFor="tb-legal" className="block text-sm font-medium">
              Legal Entity Name
            </label>
            <Input
              id="tb-legal"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="Royal Hospitality Pvt Ltd"
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tb-email" className="block text-sm font-medium">
                Billing Email
              </label>
              <Input
                id="tb-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="billing@royalmasala.in"
                className="mt-1"
              />
            </div>
            <div>
              <label htmlFor="tb-phone" className="block text-sm font-medium">
                Contact Phone
              </label>
              <Input
                id="tb-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Creating...' : 'Create Tenant'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SuspendTenantDialog
        target={suspendTarget}
        isPending={lifecycleMutation.isPending}
        onClose={() => setSuspendTarget(null)}
        onConfirm={(businessId, action, reason) =>
          lifecycleMutation.mutate({ businessId, action, reason })
        }
      />
    </div>
  );
}
