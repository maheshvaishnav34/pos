import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Plus, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { menuApi, type MenuVersionRecord } from '../api/menu.api.js';

export function MenuVersionsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canPublish = hasPermission(currentUser, PERMISSIONS.MENU_PUBLISH);
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [changeSummary, setChangeSummary] = useState('');

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishVersionId, setPublishVersionId] = useState('');
  const [selectedOutletIds, setSelectedOutletIds] = useState<string[]>([]);

  const versionsQuery = useQuery({
    queryKey: businessId ? queryKeys.menu.versions(businessId) : ['menu', 'versions'],
    queryFn: () => menuApi.listVersions(businessId!),
    enabled: Boolean(businessId),
  });

  const outletsQuery = useQuery({
    queryKey: businessId ? queryKeys.outlets.list({ businessId, limit: 100 }) : ['outlets'],
    queryFn: () => outletsApi.list({ businessId: businessId!, limit: 100 }),
    enabled: Boolean(businessId && publishOpen),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      menuApi.createVersion({
        businessId: businessId!,
        label: label.trim() || undefined,
        changeSummary: changeSummary.trim() || undefined,
      }),
    onSuccess: async () => {
      setCreateOpen(false);
      setLabel('');
      setChangeSummary('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Menu snapshot version created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      menuApi.publishMenu({
        businessId: businessId!,
        versionId: publishVersionId || undefined,
        outletIds: selectedOutletIds,
      }),
    onSuccess: async () => {
      setPublishOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Menu published to selected outlets');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<MenuVersionRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'version',
        header: 'Version',
        cell: ({ row }) => (
          <div>
            <p className="font-bold text-[var(--ink-primary)]">
              v{row.original.versionNumber} {row.original.label ? `• ${row.original.label}` : ''}
            </p>
            <p className="text-xs text-[var(--ink-muted)]">
              {row.original.changeSummary ?? 'Catalog snapshot'}
            </p>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'publishedAt',
        header: 'Published At',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.publishedAt ?? row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canPublish ? (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setPublishVersionId(row.original.id);
                  setPublishOpen(true);
                }}
              >
                <Send className="size-3.5" aria-hidden="true" />
                Push to Outlets
              </Button>
            </div>
          ) : null,
      },
    ],
    [canPublish],
  );

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Menu Versioning & Publish"
          description="Head-office menu snapshots and push."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Versioning" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Versioning & Head-Office Publish"
        description="Snapshot menu updates and push catalog versions to selected branch outlets."
        actions={
          canPublish ? (
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Create Snapshot
            </Button>
          ) : null
        }
      />

      <DataTable
        caption="Menu catalog versions"
        columns={columns}
        data={versionsQuery.data ?? []}
        isLoading={versionsQuery.isLoading}
        emptyTitle="No menu versions yet"
        emptyDescription="Create a snapshot version before pushing menu changes to outlets."
      />

      <SideDrawer open={createOpen} onOpenChange={setCreateOpen} title="Create Menu Snapshot">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="mv-label" className="block text-sm font-medium">
              Version Label
            </label>
            <Input
              id="mv-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Winter Menu 2026"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="mv-sum" className="block text-sm font-medium">
              Change Summary
            </label>
            <Input
              id="mv-sum"
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              placeholder="Added seasonal soups and updated combo prices"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              Create Version
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer open={publishOpen} onOpenChange={setPublishOpen} title="Push Menu to Outlets">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            publishMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <p className="text-sm font-medium">Select Target Outlets *</p>
            {(outletsQuery.data?.items ?? []).map((o) => {
              const checked = selectedOutletIds.includes(o.id);
              return (
                <label
                  key={o.id}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] p-2.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setSelectedOutletIds((prev) =>
                        e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id),
                      )
                    }
                  />
                  <span>
                    {o.outletName} (<code>{o.outletCode}</code>)
                  </span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPublishOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={selectedOutletIds.length === 0 || publishMutation.isPending}
            >
              Publish Now
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
