import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency, toDecimalString } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { customersApi } from '../api/customers.api.js';
import { loyaltyApi } from '../api/loyalty.api.js';
import { GdprExportButton } from '../components/GdprExportButton.js';
import { LoyaltyPointsBadge } from '../components/LoyaltyPointsBadge.js';
import { TierEvaluationCard } from '../components/TierEvaluationCard.js';
import type { ConsentChannel } from '../types/crm.types.js';

const CHANNELS: ConsentChannel[] = ['SMS', 'EMAIL', 'WHATSAPP', 'PUSH', 'MARKETING'];

export function CustomerDetailPage() {
  const { id = '' } = useParams();
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canManageCustomer = hasPermission(user, PERMISSIONS.CUSTOMERS_MANAGE);
  const canManageLoyalty = hasPermission(user, PERMISSIONS.LOYALTY_MANAGE);
  const queryClient = useQueryClient();

  const [adjustPoints, setAdjustPoints] = useState('50');
  const [adjustNotes, setAdjustNotes] = useState('');

  const customerQuery = useQuery({
    queryKey:
      businessId && id ? queryKeys.crm.customerDetail(businessId, id) : ['crm', 'cust', 'none'],
    queryFn: () => customersApi.getById(businessId!, id),
    enabled: Boolean(businessId && id),
  });

  const loyaltyQuery = useQuery({
    queryKey: id ? queryKeys.crm.customerLoyalty(id, 1) : ['crm', 'loyalty', 'none'],
    queryFn: () => loyaltyApi.getCustomerLoyalty(id, 1),
    enabled: Boolean(id),
  });

  const tiersQuery = useQuery({
    queryKey: businessId ? queryKeys.crm.tiers(businessId) : ['crm', 'tiers', 'none'],
    queryFn: () => loyaltyApi.listTiers(businessId!),
    enabled: Boolean(businessId),
  });

  const ordersQuery = useQuery({
    queryKey: id ? queryKeys.crm.customerOrders(id) : ['crm', 'orders', 'none'],
    queryFn: () => customersApi.getCustomerOrders(id),
    enabled: Boolean(id),
  });

  const consentMutation = useMutation({
    mutationFn: ({ channel, isGranted }: { channel: ConsentChannel; isGranted: boolean }) =>
      customersApi.updateConsents(id, [{ channel, isGranted, consentSource: 'ADMIN_CONSOLE' }]),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Consent preference saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const earnPointsMutation = useMutation({
    mutationFn: () =>
      loyaltyApi.recordTransaction(id, {
        outletId: outletId!,
        txType: 'ADJUSTMENT',
        points: toDecimalString(adjustPoints),
        notes: adjustNotes.trim() || 'Manual admin adjustment',
      }),
    onSuccess: async () => {
      setAdjustNotes('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success('Loyalty points updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Customer Profile" description="Guest loyalty & visit history." />
        <TenantScopeRequiredNotice scope="business" moduleName="Customer Profile" />
      </div>
    );
  }

  const customer = customerQuery.data;
  if (!customer) {
    return customerQuery.isLoading ? (
      <div className="h-64 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
    ) : (
      <p className="text-sm text-[var(--ink-muted)]">Customer not found.</p>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        description={`${customer.phone} • Referral Code: ${customer.referralCode}`}
        actions={<GdprExportButton businessId={businessId} customerId={customer.id} />}
      />

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile & Consents</TabsTrigger>
          <TabsTrigger value="loyalty">Loyalty Ledger</TabsTrigger>
          <TabsTrigger value="orders">
            Visit Orders ({ordersQuery.data?.orders?.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3 text-sm">
            <h3 className="font-bold text-[var(--ink-primary)]">Guest Summary</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <span className="text-[var(--ink-muted)]">Status</span>
              <StatusBadge status={customer.status} />
              <span className="text-[var(--ink-muted)]">Email</span>
              <span>{customer.email ?? '—'}</span>
              <span className="text-[var(--ink-muted)]">Total Visits</span>
              <span className="font-semibold tabular-nums">{customer.totalVisits}</span>
              <span className="text-[var(--ink-muted)]">Total Spend</span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(customer.totalSpend)}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">GDPR Consent Channels</h3>
            <div className="space-y-2">
              {CHANNELS.map((ch) => {
                const granted = customer.channelConsents[ch] ?? false;
                return (
                  <label
                    key={ch}
                    className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium"
                  >
                    <span>{ch} Communications</span>
                    <input
                      type="checkbox"
                      checked={granted}
                      disabled={!canManageCustomer || consentMutation.isPending}
                      onChange={(e) =>
                        consentMutation.mutate({ channel: ch, isGranted: e.target.checked })
                      }
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="loyalty" className="mt-4 space-y-5">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Points Balance</h3>
                <LoyaltyPointsBadge
                  points={customer.loyaltyPoints}
                  tierName={customer.loyaltyTier}
                />
              </div>

              {canManageLoyalty && outletId ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    earnPointsMutation.mutate();
                  }}
                  className="flex flex-wrap items-end gap-2 border-t border-[var(--border-subtle)] pt-3"
                >
                  <div className="w-28">
                    <label className="block text-xs font-medium">Points (+/-)</label>
                    <Input
                      value={adjustPoints}
                      onChange={(e) => setAdjustPoints(e.target.value)}
                      className="mt-1 tabular-nums"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-medium">Reason</label>
                    <Input
                      value={adjustNotes}
                      onChange={(e) => setAdjustNotes(e.target.value)}
                      placeholder="Bonus points"
                      className="mt-1"
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={earnPointsMutation.isPending}>
                    Adjust Points
                  </Button>
                </form>
              ) : null}
            </div>

            <TierEvaluationCard customer={customer} tiers={tiersQuery.data ?? []} />
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-2">
            <h3 className="text-sm font-bold">Point Ledger</h3>
            {(loyaltyQuery.data?.ledger ?? []).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2 text-xs last:border-none"
              >
                <div>
                  <StatusBadge status={tx.txType} />
                  <span className="ml-2 text-[var(--ink-secondary)]">
                    {tx.notes ?? 'Transaction'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-bold tabular-nums">{tx.points} pts</span>
                  <span className="ml-3 text-[var(--ink-muted)]">
                    {formatInTimezone(tx.createdAt)}
                  </span>
                </div>
              </div>
            ))}
            {(loyaltyQuery.data?.ledger?.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">No loyalty transactions yet.</p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="orders" className="mt-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-2">
            {(ordersQuery.data?.orders ?? []).map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2.5 text-xs last:border-none"
              >
                <div>
                  <span className="font-bold">{ord.orderNumber}</span>
                  <span className="ml-2 text-[var(--ink-muted)]">{ord.orderType}</span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={ord.status} />
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(ord.totalAmount)}
                  </span>
                </div>
              </div>
            ))}
            {(ordersQuery.data?.orders?.length ?? 0) === 0 ? (
              <p className="text-xs text-[var(--ink-muted)]">
                No past orders linked to this guest.
              </p>
            ) : null}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
