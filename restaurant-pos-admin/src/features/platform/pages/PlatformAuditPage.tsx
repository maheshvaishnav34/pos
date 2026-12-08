import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { formatInTimezone } from '@/lib/date.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Database, Eye, RefreshCw, Server } from 'lucide-react';
import { useMemo, useState } from 'react';
import { platformApi } from '../api/platform.api.js';
import type { PlatformAuditLog } from '../types/platform.types.js';

function resolveComponentStatus(value: { status?: string } | string | undefined): string {
  if (!value) return 'UNKNOWN';
  if (typeof value === 'string') return value.toUpperCase();
  return (value.status ?? 'OK').toUpperCase();
}

export function PlatformAuditPage() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [businessIdFilter, setBusinessIdFilter] = useState('');
  const [inspecting, setInspecting] = useState<PlatformAuditLog | null>(null);

  const healthQuery = useQuery({
    queryKey: queryKeys.platform.health,
    queryFn: () => platformApi.getSystemHealth(),
  });

  const auditQuery = useQuery({
    queryKey: queryKeys.platform.auditLogs({ page, actionFilter, businessIdFilter }),
    queryFn: () =>
      platformApi.listAuditLogs({
        page,
        limit: 25,
        action: actionFilter.trim() || undefined,
        businessId: businessIdFilter.trim() || undefined,
      }),
  });

  const columns: ColumnDef<PlatformAuditLog, unknown>[] = useMemo(
    () => [
      {
        id: 'timestamp',
        header: 'Timestamp',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'action',
        header: 'Action',
        cell: ({ row }) => (
          <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs font-semibold">
            {row.original.action}
          </code>
        ),
      },
      {
        id: 'actor',
        header: 'Actor',
        cell: ({ row }) => (
          <div className="text-xs">
            <p className="font-medium text-[var(--ink-primary)]">
              {row.original.user?.name ?? row.original.userId ?? 'System'}
            </p>
            {row.original.user?.email ? (
              <p className="text-[var(--ink-muted)]">{row.original.user.email}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'entity',
        header: 'Entity / Business',
        cell: ({ row }) => (
          <div className="text-xs text-[var(--ink-secondary)]">
            <p>
              {row.original.entity ?? '—'}{' '}
              {row.original.entityId ? `(${row.original.entityId.slice(0, 8)}...)` : ''}
            </p>
            {row.original.business ? (
              <p className="text-[var(--ink-muted)]">{row.original.business.name}</p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setInspecting(row.original)}
            >
              <Eye className="size-3.5" aria-hidden="true" />
              Metadata
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const health = healthQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform System Health & Audit Logs"
        description="Inspect PostgreSQL, Redis, global tenant counts, and immutable compliance audit trails."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={healthQuery.isFetching || auditQuery.isFetching}
            onClick={() => {
              void healthQuery.refetch();
              void auditQuery.refetch();
            }}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--ink-muted)]">
            <span>API Cluster</span>
            <Server className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <StatusBadge status={health?.status ? health.status.toUpperCase() : 'ACTIVE'} />
          </div>
          <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
            Uptime:{' '}
            {typeof health?.uptime === 'number' ? `${Math.round(health.uptime / 60)} min` : 'Live'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--ink-muted)]">
            <span>PostgreSQL</span>
            <Database className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <StatusBadge status={resolveComponentStatus(health?.database)} />
          </div>
          <p className="mt-1.5 text-xs text-[var(--ink-muted)]">Primary Prisma datastore</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-[var(--ink-muted)]">
            <span>Redis Cache</span>
            <Activity className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <StatusBadge status={resolveComponentStatus(health?.redis)} />
          </div>
          <p className="mt-1.5 text-xs text-[var(--ink-muted)]">Sessions, queues & consolidation</p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">
            Tenant Footprint
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[var(--ink-primary)]">
            {health?.counts?.businesses ?? '—'} Brands
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            {health?.counts?.outlets ?? 0} outlets • {health?.counts?.users ?? 0} users
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="w-64">
          <Input
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter action (e.g. SUSPEND, LOGIN)..."
          />
        </div>
        <div className="w-72">
          <Input
            value={businessIdFilter}
            onChange={(e) => {
              setBusinessIdFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Business UUID..."
          />
        </div>
      </div>

      <DataTable
        caption="Platform security and administrative audit logs"
        columns={columns}
        data={auditQuery.data?.items ?? []}
        meta={auditQuery.data?.meta}
        isLoading={auditQuery.isLoading}
        onPageChange={setPage}
        emptyTitle="No audit events matched"
        emptyDescription="Administrative mutations and platform security actions are logged here."
      />

      <SideDrawer
        open={Boolean(inspecting)}
        onOpenChange={(o) => !o && setInspecting(null)}
        title={inspecting?.action ?? 'Audit Event Details'}
        size="lg"
      >
        {inspecting ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-subtle)] p-3">
              <div>
                <p className="text-[var(--ink-muted)]">IP Address</p>
                <p className="font-mono font-semibold">{inspecting.ipAddress ?? '—'}</p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">Timestamp</p>
                <p className="font-semibold">{formatInTimezone(inspecting.createdAt)}</p>
              </div>
            </div>
            <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
              {JSON.stringify(inspecting.metadata ?? {}, null, 2)}
            </pre>
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
