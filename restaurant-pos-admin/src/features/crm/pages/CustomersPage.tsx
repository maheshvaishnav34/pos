import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye, GitMerge, Pencil, Plus } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { customersApi } from '../api/customers.api.js';
import { CustomerMergeDialog } from '../components/CustomerMergeDialog.js';
import { CustomerSearchBar } from '../components/CustomerSearchBar.js';
import { GdprExportButton } from '../components/GdprExportButton.js';
import { LoyaltyPointsBadge } from '../components/LoyaltyPointsBadge.js';
import type { CustomerProfile } from '../types/crm.types.js';

export function CustomersPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.CUSTOMERS_MANAGE);
  const canMerge = hasPermission(user, PERMISSIONS.CUSTOMERS_MERGE);
  const canExport = hasPermission(user, PERMISSIONS.CUSTOMERS_EXPORT);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerProfile | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const handleSearch = useCallback((q: string) => {
    setSearch(q);
    setPage(1);
  }, []);

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.crm.customers(businessId, { page, search })
      : ['crm', 'customers', 'none'],
    queryFn: () => customersApi.list(businessId!, { page, search: search || undefined, limit: 20 }),
    enabled: Boolean(businessId),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return customersApi.update(businessId!, editing.id, {
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          notes: notes.trim() || undefined,
        });
      }
      return customersApi.create(businessId!, {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      toast.success(editing ? 'Customer updated' : 'Customer profile created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const openEditor = (c: CustomerProfile | null) => {
    setEditing(c);
    setName(c?.name ?? '');
    setPhone(c?.phone ?? '');
    setEmail(c?.email ?? '');
    setNotes(c?.notes ?? '');
    setDrawerOpen(true);
  };

  const columns: ColumnDef<CustomerProfile, unknown>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Customer',
        cell: ({ row }) => (
          <div>
            <Link
              to={`/crm/customers/${row.original.id}`}
              className="font-semibold text-[var(--ink-primary)] hover:text-[var(--brand-primary)] hover:underline"
            >
              {row.original.name}
            </Link>
            <p className="text-xs text-[var(--ink-muted)]">{row.original.phone}</p>
          </div>
        ),
      },
      {
        id: 'email',
        header: 'Email',
        cell: ({ row }) => <span className="text-xs">{row.original.email ?? '—'}</span>,
      },
      {
        id: 'loyalty',
        header: 'Loyalty',
        cell: ({ row }) => (
          <LoyaltyPointsBadge
            points={row.original.loyaltyPoints}
            tierName={row.original.loyaltyTier}
          />
        ),
      },
      {
        id: 'spend',
        header: 'Total Spend',
        cell: ({ row }) => (
          <span className="font-semibold tabular-nums">
            {formatCurrency(row.original.totalSpend)} ({row.original.totalVisits} visits)
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'lastVisit',
        header: 'Last Visit',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {row.original.lastVisitAt ? formatInTimezone(row.original.lastVisitAt) : 'Never'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon" asChild>
              <Link
                to={`/crm/customers/${row.original.id}`}
                aria-label={`View ${row.original.name}`}
              >
                <Eye className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            {canManage ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => openEditor(row.original)}
                aria-label={`Edit ${row.original.name}`}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [canManage],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Customers" description="Guest CRM, visits, and consent records." />
        <TenantScopeRequiredNotice scope="business" moduleName="Customers Directory" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers Directory"
        description="Search guest profiles, lifetime spend, loyalty points, and GDPR marketing consents."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canExport ? <GdprExportButton businessId={businessId} /> : null}
            {canMerge || canManage ? (
              <Button type="button" variant="outline" onClick={() => setMergeOpen(true)}>
                <GitMerge className="size-4" aria-hidden="true" />
                Merge Duplicates
              </Button>
            ) : null}
            {canManage ? (
              <Button type="button" onClick={() => openEditor(null)}>
                <Plus className="size-4" aria-hidden="true" />
                Add Customer
              </Button>
            ) : null}
          </div>
        }
      />

      <CustomerSearchBar onSearch={handleSearch} />

      <DataTable
        caption="Customers directory"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.name}` : 'New Customer'}
        size="md"
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium">Guest Name *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="mt-1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Phone *</label>
            <Input
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
              placeholder="+919876543210"
              className="mt-1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Email</label>
            <Input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <label className="block text-sm font-medium">Notes</label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : 'Save Customer'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <CustomerMergeDialog open={mergeOpen} onOpenChange={setMergeOpen} businessId={businessId} />
    </div>
  );
}
