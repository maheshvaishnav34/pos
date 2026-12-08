import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { suppliersApi } from '../api/suppliers.api.js';
import type { SupplierRecord } from '../types/inventory.types.js';

export function SuppliersPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.SUPPLIERS_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SupplierRecord | null>(null);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.inventory.suppliers(businessId, { page, search })
      : ['inventory', 'suppliers', 'none'],
    queryFn: () => suppliersApi.list(businessId!, { page, search, limit: 20 }),
    enabled: Boolean(businessId),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      if (editing) {
        return suppliersApi.update(businessId!, editing.id, {
          name: name.trim(),
          contactName: contactName.trim() || undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          gstin: gstin.trim() || undefined,
        });
      }
      return suppliersApi.create(businessId!, {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        contactName: contactName.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        gstin: gstin.trim() || undefined,
      });
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success(editing ? 'Supplier updated' : 'Supplier added');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => suppliersApi.remove(businessId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.inventory.all });
      toast.success('Supplier removed');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const openEditor = (s: SupplierRecord | null) => {
    setEditing(s);
    setName(s?.name ?? '');
    setCode(s?.code ?? '');
    setContactName(s?.contactName ?? '');
    setPhone(s?.phone ?? '');
    setEmail(s?.email ?? '');
    setGstin(s?.gstin ?? '');
    setDrawerOpen(true);
  };

  const columns: ColumnDef<SupplierRecord, unknown>[] = useMemo(
    () => [
      { id: 'name', header: 'Supplier', cell: ({ row }) => <strong>{row.original.name}</strong> },
      {
        id: 'code',
        header: 'Code',
        cell: ({ row }) => <code className="text-xs">{row.original.code}</code>,
      },
      {
        id: 'contact',
        header: 'Contact',
        cell: ({ row }) => (
          <div className="text-xs">
            <p>{row.original.contactName ?? '—'}</p>
            <p className="text-[var(--ink-muted)]">
              {row.original.phone ?? row.original.email ?? ''}
            </p>
          </div>
        ),
      },
      { id: 'gstin', header: 'GSTIN', cell: ({ row }) => row.original.gstin ?? '—' },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManage ? (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => openEditor(row.original)}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                onClick={() => setDeleteTarget(row.original)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Suppliers" description="Vendor master for procurement." />
        <TenantScopeRequiredNotice scope="business" moduleName="Suppliers" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers & Vendors"
        description="Manage raw-material suppliers, GSTIN tax details, and payment terms."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor(null)}>
              <Plus className="size-4" aria-hidden="true" />
              Add Supplier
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
          placeholder="Search vendor name or code..."
        />
      </div>

      <DataTable
        caption="Suppliers directory"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
      />

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.name}` : 'New Supplier'}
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
            <label className="block text-sm font-medium">Supplier Name *</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="mt-1"
            />
          </div>
          {!editing ? (
            <div>
              <label className="block text-sm font-medium">Vendor Code *</label>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                placeholder="SUP_DAIRY"
                className="mt-1 uppercase"
              />
            </div>
          ) : null}
          <div>
            <label className="block text-sm font-medium">Contact Person</label>
            <Input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="mt-1"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Phone</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="block text-sm font-medium">Email</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium">GSTIN</label>
            <Input
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="mt-1 uppercase"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              Save Supplier
            </Button>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Remove Supplier?"
        description={`Delete "${deleteTarget?.name ?? ''}"?`}
        variant="destructive"
        confirmLabel="Remove"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
