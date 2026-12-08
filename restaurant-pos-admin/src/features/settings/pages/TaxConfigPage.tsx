import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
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
import { settingsApi } from '../api/settings.api.js';
import { TaxRuleForm } from '../components/TaxRuleForm.js';
import type { TaxConfig, UpsertTaxConfigPayload } from '../types/settings.types.js';

export function TaxConfigPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.TAX_MANAGE);
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<TaxConfig | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TaxConfig | null>(null);

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.settings.tax(businessId, { page })
      : ['settings', 'tax', 'none'],
    queryFn: () => settingsApi.listTaxConfigs(businessId!, { page, limit: 20 }),
    enabled: Boolean(businessId),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: UpsertTaxConfigPayload) => {
      if (editing) {
        return settingsApi.updateTaxConfig(businessId!, editing.id, payload);
      }
      return settingsApi.createTaxConfig(businessId!, payload);
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success(editing ? 'Tax rule updated' : 'Tax rule created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => settingsApi.deleteTaxConfig(businessId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success('Tax rule deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<TaxConfig, unknown>[] = useMemo(
    () => [
      {
        id: 'label',
        header: 'Tax Label',
        cell: ({ row }) => (
          <span className="font-semibold text-[var(--ink-primary)]">{row.original.taxLabel}</span>
        ),
      },
      {
        id: 'rate',
        header: 'Rate',
        cell: ({ row }) => (
          <span className="font-mono text-sm font-semibold tabular-nums">{row.original.rate}%</span>
        ),
      },
      {
        id: 'applicableTo',
        header: 'Applies To',
        cell: ({ row }) => (
          <span className="rounded-lg bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium">
            {row.original.applicableTo}
          </span>
        ),
      },
      {
        id: 'compound',
        header: 'Type',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {row.original.isCompound ? 'Compound' : 'Standard'}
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
          canManage ? (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Edit tax rule"
                onClick={() => {
                  setEditing(row.original);
                  setDrawerOpen(true);
                }}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                aria-label="Delete tax rule"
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
        <PageHeader
          title="Tax Slabs & Rules"
          description="Manage business-wide CGST, SGST, VAT & service taxes."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Tax Configuration" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tax Configuration & GST Slabs"
        description="Define category-specific tax slabs (CGST, SGST, VAT) and compound calculation behavior."
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditing(null);
                setDrawerOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Tax Rule
            </Button>
          ) : null
        }
      />

      <DataTable
        caption="Business tax rules"
        columns={columns}
        data={query.data?.items ?? []}
        meta={query.data?.meta}
        isLoading={query.isLoading}
        onPageChange={setPage}
        emptyTitle="No tax rules configured"
        emptyDescription="Create GST or VAT rules for your menu categories."
      />

      <SideDrawer
        open={drawerOpen}
        onOpenChange={(o) => {
          setDrawerOpen(o);
          if (!o) setEditing(null);
        }}
        title={editing ? `Edit Tax Rule: ${editing.taxLabel}` : 'Add Tax Rule'}
        isBusy={saveMutation.isPending}
      >
        <TaxRuleForm
          initialValue={editing}
          isSubmitting={saveMutation.isPending}
          onSubmit={(payload) => saveMutation.mutate(payload)}
          onCancel={() => {
            setDrawerOpen(false);
            setEditing(null);
          }}
        />
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Tax Rule?"
        description={`Delete "${deleteTarget?.taxLabel ?? ''}" (${deleteTarget?.rate ?? ''}%)?`}
        variant="destructive"
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
