import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { formatInTimezone } from '@/lib/date.js';
import { queryKeys } from '@/lib/query-keys.js';
import type { Permission } from '@/types/rbac.types.js';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { ArrowLeft, KeyRound, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { rbacApi } from '../api/rbac.api.js';
import { PermissionFormDrawer } from '../components/PermissionFormDrawer.js';

const ALL_MODULES = '__ALL__';

export function PermissionsPage() {
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState<string>(ALL_MODULES);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const permissionsQuery = useQuery({
    queryKey: queryKeys.permissions.list({}),
    queryFn: () => rbacApi.listPermissions(),
  });

  const permissions = useMemo(() => permissionsQuery.data ?? [], [permissionsQuery.data]);

  const availableModules = useMemo(() => {
    const counts = new Map<string, number>();
    for (const perm of permissions) {
      counts.set(perm.module, (counts.get(perm.module) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [permissions]);

  const filteredPermissions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return permissions.filter((perm) => {
      if (moduleFilter !== ALL_MODULES && perm.module !== moduleFilter) return false;
      if (!term) return true;
      return (
        perm.code.toLowerCase().includes(term) ||
        perm.name.toLowerCase().includes(term) ||
        perm.module.toLowerCase().includes(term) ||
        (perm.description ?? '').toLowerCase().includes(term)
      );
    });
  }, [permissions, moduleFilter, search]);

  const columns: ColumnDef<Permission, unknown>[] = useMemo(
    () => [
      {
        id: 'code',
        header: 'Permission Code',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <KeyRound className="size-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            <code className="font-semibold text-[var(--ink-primary)]">{row.original.code}</code>
          </div>
        ),
      },
      {
        id: 'name',
        header: 'Capability Name',
        cell: ({ row }) => (
          <span className="font-medium text-[var(--ink-primary)]">{row.original.name}</span>
        ),
      },
      {
        id: 'module',
        header: 'Module',
        cell: ({ row }) => <Badge variant="secondary">{row.original.module}</Badge>,
      },
      {
        id: 'kind',
        header: 'Type',
        cell: ({ row }) =>
          row.original.isSystem ? (
            <Badge variant="info">System</Badge>
          ) : (
            <Badge variant="success">Custom</Badge>
          ),
      },
      {
        id: 'description',
        header: 'Description',
        cell: ({ row }) => (
          <span className="text-sm text-[var(--ink-secondary)]">
            {row.original.description ?? '—'}
          </span>
        ),
      },
      {
        id: 'createdAt',
        header: 'Created',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-muted)]">
            {formatInTimezone(row.original.createdAt)}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <Link
        to="/roles"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to Roles &amp; Matrix
      </Link>

      <PageHeader
        title="Permission Catalog"
        description="Inspect module permissions across the platform and register custom RBAC capabilities."
        actions={
          <Button type="button" onClick={() => setDrawerOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Add Permission
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:grid-cols-3">
        <div className="relative sm:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search permissions catalog"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search permission code, name, or description..."
            className="pl-9"
          />
        </div>

        <Select value={moduleFilter} onValueChange={setModuleFilter}>
          <SelectTrigger aria-label="Filter by module">
            <SelectValue placeholder="All Modules" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_MODULES}>All Modules ({permissions.length})</SelectItem>
            {availableModules.map(([mod, count]) => (
              <SelectItem key={mod} value={mod}>
                {mod} ({count})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        caption="RBAC permissions catalog"
        columns={columns}
        data={filteredPermissions}
        isLoading={permissionsQuery.isLoading}
        emptyTitle="No permissions match your filters"
        emptyDescription="Clear the search input or register a custom permission above."
      />

      <PermissionFormDrawer open={drawerOpen} onOpenChange={setDrawerOpen} />
    </div>
  );
}
