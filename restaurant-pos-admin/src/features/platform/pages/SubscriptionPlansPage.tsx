import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { platformApi } from '../api/platform.api.js';
import { PlanEditorForm } from '../components/PlanEditorForm.js';
import type {
  PlatformSubscriptionPlan,
  SubscriptionStatus,
  TenantSubscriptionRecord,
  UpsertSubscriptionPlanPayload,
} from '../types/platform.types.js';

export function SubscriptionPlansPage() {
  const currentUser = useAuthStore((s) => s.user);
  const canManageSubs = hasPermission(currentUser, PERMISSIONS.PLATFORM_SUBSCRIPTIONS);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'plans' | 'subscriptions'>('plans');
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlatformSubscriptionPlan | null>(null);

  const [assignOpen, setAssignOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<TenantSubscriptionRecord | null>(null);
  const [subBusinessId, setSubBusinessId] = useState('');
  const [subPlanId, setSubPlanId] = useState('');
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>('ACTIVE');

  const plansQuery = useQuery({
    queryKey: queryKeys.platform.plans({}),
    queryFn: () => platformApi.listPlans(),
  });

  const subsQuery = useQuery({
    queryKey: queryKeys.platform.subscriptions({}),
    queryFn: () => platformApi.listSubscriptions({}),
    enabled: tab === 'subscriptions' || assignOpen,
  });

  const businessesQuery = useQuery({
    queryKey: queryKeys.platform.tenants({ page: 1, limit: 100 }),
    queryFn: () => platformApi.listBusinesses({ page: 1, limit: 100 }),
    enabled: assignOpen,
  });

  const savePlanMutation = useMutation({
    mutationFn: (payload: UpsertSubscriptionPlanPayload) =>
      editingPlan
        ? platformApi.updatePlan(editingPlan.id, payload)
        : platformApi.createPlan(payload),
    onSuccess: async () => {
      setPlanDrawerOpen(false);
      setEditingPlan(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      toast.success(editingPlan ? 'Subscription plan updated' : 'Subscription plan created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const saveSubMutation = useMutation({
    mutationFn: () => {
      if (editingSub) {
        return platformApi.updateSubscription(editingSub.id, {
          planId: subPlanId,
          status: subStatus,
        });
      }
      return platformApi.createSubscription({
        businessId: subBusinessId,
        planId: subPlanId,
        status: subStatus,
      });
    },
    onSuccess: async () => {
      setAssignOpen(false);
      setEditingSub(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.platform.all });
      toast.success('Tenant subscription saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const openAssignDrawer = useCallback(
    (sub?: TenantSubscriptionRecord) => {
      if (sub) {
        setEditingSub(sub);
        setSubBusinessId(sub.businessId);
        setSubPlanId(sub.planId);
        setSubStatus(sub.status);
      } else {
        setEditingSub(null);
        setSubBusinessId('');
        setSubPlanId(plansQuery.data?.[0]?.id ?? '');
        setSubStatus('ACTIVE');
      }
      setAssignOpen(true);
    },
    [plansQuery.data],
  );

  const planColumns: ColumnDef<PlatformSubscriptionPlan, unknown>[] = useMemo(
    () => [
      {
        id: 'plan',
        header: 'Plan',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.name}</p>
            <p className="font-mono text-xs text-[var(--ink-muted)]">{row.original.code}</p>
          </div>
        ),
      },
      {
        id: 'quotas',
        header: 'Quotas',
        cell: ({ row }) => (
          <span className="text-xs tabular-nums text-[var(--ink-secondary)]">
            {row.original.maxOutlets} outlets • {row.original.maxUsers} users
          </span>
        ),
      },
      {
        id: 'monthly',
        header: 'Monthly',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.monthlyPrice)}
          </span>
        ),
      },
      {
        id: 'annual',
        header: 'Annual',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.annualPrice)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManageSubs ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Edit plan"
                onClick={() => {
                  setEditingPlan(row.original);
                  setPlanDrawerOpen(true);
                }}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManageSubs],
  );

  const subColumns: ColumnDef<TenantSubscriptionRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'tenant',
        header: 'Business',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">
              {row.original.business?.name ?? row.original.businessId}
            </p>
            {row.original.business?.businessCode ? (
              <p className="font-mono text-xs text-[var(--ink-muted)]">
                {row.original.business.businessCode}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'plan',
        header: 'Subscribed Plan',
        cell: ({ row }) => (
          <span className="font-medium text-[var(--ink-primary)]">
            {row.original.plan?.name ?? row.original.planId}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'periodEnd',
        header: 'Period End / Trial',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.currentPeriodEnd ?? row.original.trialEndsAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManageSubs ? (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Edit subscription"
                onClick={() => openAssignDrawer(row.original)}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManageSubs, openAssignDrawer],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription Plans & Tenant Quotas"
        description="Manage SaaS plan tiers (max outlets, max users, feature entitlements) and tenant billing states."
        actions={
          canManageSubs ? (
            <div className="flex items-center gap-2">
              {tab === 'plans' ? (
                <Button
                  type="button"
                  onClick={() => {
                    setEditingPlan(null);
                    setPlanDrawerOpen(true);
                  }}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Create Plan
                </Button>
              ) : (
                <Button type="button" onClick={() => openAssignDrawer()}>
                  <Plus className="size-4" aria-hidden="true" />
                  Assign Subscription
                </Button>
              )}
            </div>
          ) : null
        }
      />

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === 'plans' ? 'default' : 'outline'}
          onClick={() => setTab('plans')}
        >
          SaaS Plans ({plansQuery.data?.length ?? 0})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'subscriptions' ? 'default' : 'outline'}
          onClick={() => setTab('subscriptions')}
        >
          Tenant Subscriptions
        </Button>
      </div>

      {tab === 'plans' ? (
        <DataTable
          caption="Platform subscription plans"
          columns={planColumns}
          data={plansQuery.data ?? []}
          isLoading={plansQuery.isLoading}
          emptyTitle="No plans defined"
          emptyDescription="Create SaaS tiers controlling maxOutlets and maxUsers quotas."
        />
      ) : (
        <DataTable
          caption="Tenant active subscriptions"
          columns={subColumns}
          data={subsQuery.data ?? []}
          isLoading={subsQuery.isLoading}
          emptyTitle="No tenant subscriptions yet"
          emptyDescription="Assign a subscription plan to a tenant business."
        />
      )}

      <SideDrawer
        open={planDrawerOpen}
        onOpenChange={(o) => {
          setPlanDrawerOpen(o);
          if (!o) setEditingPlan(null);
        }}
        title={editingPlan ? `Edit Plan: ${editingPlan.name}` : 'Create Subscription Plan'}
        size="lg"
        isBusy={savePlanMutation.isPending}
      >
        <PlanEditorForm
          initialPlan={editingPlan}
          isPending={savePlanMutation.isPending}
          onSubmit={(payload) => savePlanMutation.mutate(payload)}
          onCancel={() => {
            setPlanDrawerOpen(false);
            setEditingPlan(null);
          }}
        />
      </SideDrawer>

      <SideDrawer
        open={assignOpen}
        onOpenChange={(o) => {
          setAssignOpen(o);
          if (!o) setEditingSub(null);
        }}
        title={editingSub ? 'Update Tenant Subscription' : 'Assign Tenant Subscription'}
        isBusy={saveSubMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSubMutation.mutate();
          }}
          className="space-y-4"
        >
          {!editingSub ? (
            <div>
              <label htmlFor="sub-business" className="block text-sm font-medium">
                Tenant Business *
              </label>
              <select
                id="sub-business"
                required
                value={subBusinessId}
                onChange={(e) => setSubBusinessId(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="">Select tenant business...</option>
                {(businessesQuery.data?.items ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.businessCode})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label htmlFor="sub-plan" className="block text-sm font-medium">
              Subscription Plan *
            </label>
            <select
              id="sub-plan"
              required
              value={subPlanId}
              onChange={(e) => setSubPlanId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select plan...</option>
              {(plansQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.maxOutlets} outlets / {p.maxUsers} users)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-status" className="block text-sm font-medium">
              Subscription Status
            </label>
            <select
              id="sub-status"
              value={subStatus}
              onChange={(e) => setSubStatus(e.target.value as SubscriptionStatus)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="TRIAL">TRIAL</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveSubMutation.isPending}>
              {saveSubMutation.isPending ? 'Saving...' : 'Save Subscription'}
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
