import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { parseApiError } from '@/lib/api-error.js';
import { cn } from '@/lib/cn.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { RoleScope } from '@/types/auth.types.js';
import type { Role } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Pencil, Plus, Search, Shield, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { rbacApi } from '../api/rbac.api.js';
import { PermissionMatrixGrid } from '../components/PermissionMatrixGrid.js';
import { RoleFormDrawer } from '../components/RoleFormDrawer.js';

const ALL_VALUE = '__ALL__';

export function RolesPage() {
  const actor = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<string>(ALL_VALUE);
  const [activeFilter, setActiveFilter] = useState<string>(ALL_VALUE);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles.list({
      limit: 100,
      search: search.trim() || undefined,
      scope: scopeFilter === ALL_VALUE ? undefined : (scopeFilter as RoleScope),
      isActive: activeFilter === ALL_VALUE ? undefined : activeFilter === 'true',
    }),
    queryFn: () =>
      rbacApi.listRoles({
        limit: 100,
        search: search.trim() || undefined,
        scope: scopeFilter === ALL_VALUE ? undefined : (scopeFilter as RoleScope),
        isActive: activeFilter === ALL_VALUE ? undefined : activeFilter === 'true',
      }),
  });

  const permissionsQuery = useQuery({
    queryKey: queryKeys.permissions.list({ scope: 'roles-matrix' }),
    queryFn: () => rbacApi.listPermissions(),
    staleTime: 60_000,
  });

  const roles = useMemo(() => rolesQuery.data?.items ?? [], [rolesQuery.data]);

  useEffect(() => {
    if (roles.length === 0) {
      setSelectedRoleId(null);
      return;
    }
    if (!selectedRoleId || !roles.some((r) => r.id === selectedRoleId)) {
      const preferred = roles.find((r) => !r.isSystem) ?? roles[0];
      if (preferred) {
        setSelectedRoleId(preferred.id);
      }
    }
  }, [roles, selectedRoleId]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const deleteMutation = useMutation({
    mutationFn: (id: string) => rbacApi.deleteRole(id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
      toast.success('Custom role deleted');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Permissions Matrix"
        description="Manage system and custom roles, enforce hierarchy protection, and configure module-level RBAC permissions."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" asChild>
              <Link to="/permissions">Permission Catalog</Link>
            </Button>
            <Button
              type="button"
              onClick={() => {
                setEditingRole(null);
                setDrawerOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Create Custom Role
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 sm:grid-cols-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Search roles"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search role name or code..."
            className="pl-9"
          />
        </div>

        <Select value={scopeFilter} onValueChange={setScopeFilter}>
          <SelectTrigger aria-label="Filter by role scope">
            <SelectValue placeholder="All Scopes" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All Scopes</SelectItem>
            <SelectItem value="PLATFORM">PLATFORM</SelectItem>
            <SelectItem value="BUSINESS">BUSINESS</SelectItem>
            <SelectItem value="OUTLET">OUTLET</SelectItem>
          </SelectContent>
        </Select>

        <Select value={activeFilter} onValueChange={setActiveFilter}>
          <SelectTrigger aria-label="Filter by role active state">
            <SelectValue placeholder="All Active States" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All Active States</SelectItem>
            <SelectItem value="true">Active Only</SelectItem>
            <SelectItem value="false">Inactive Only</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Shield className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
              Roles ({roles.length})
            </CardTitle>
            <CardDescription>Select a role to edit its permissions matrix.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {rolesQuery.isLoading ? (
              <div className="space-y-2">
                <div className="h-16 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
                <div className="h-16 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
              </div>
            ) : roles.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No roles match your filters.</p>
            ) : (
              roles.map((role) => {
                const isSelected = role.id === selectedRole?.id;
                const hierarchyLocked = Boolean(
                  actor &&
                  !actor.isSuperAdmin &&
                  role.hierarchyLevel <= actor.highestHierarchyLevel,
                );
                const deleteDisabled = role.isSystem || hierarchyLocked;

                return (
                  <div
                    key={role.id}
                    className={cn(
                      'rounded-xl border p-3 transition-colors',
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-muted)]/40',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedRoleId(role.id)}
                        className="flex-1 cursor-pointer text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[var(--ink-primary)]">
                            {role.name}
                          </span>
                          {role.isSystem ? (
                            <Badge variant="info" className="gap-1">
                              <Lock className="size-3" aria-hidden="true" />
                              System
                            </Badge>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-xs text-[var(--ink-muted)]">
                          <code>{role.code}</code> • {role.scope} • Lvl {role.hierarchyLevel}
                        </div>
                      </button>
                      <StatusBadge status={role.isActive ? 'ACTIVE' : 'INACTIVE'} />
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-2">
                      <span className="text-xs text-[var(--ink-secondary)] tabular-nums">
                        {role.permissions.length} permission(s)
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={hierarchyLocked && role.code === 'SUPER_ADMIN'}
                          aria-label={`Edit role ${role.name}`}
                          onClick={() => {
                            setEditingRole(role);
                            setDrawerOpen(true);
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={deleteDisabled}
                          aria-label={`Delete role ${role.name}`}
                          title={
                            role.isSystem
                              ? 'System-critical roles cannot be deleted'
                              : 'Delete custom role'
                          }
                          onClick={() => setDeleteTarget(role)}
                          className="text-[var(--status-danger)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] disabled:opacity-40"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <div className="xl:col-span-8">
          {selectedRole ? (
            <PermissionMatrixGrid
              role={selectedRole}
              permissions={permissionsQuery.data ?? []}
              isLoadingPermissions={permissionsQuery.isLoading}
            />
          ) : (
            <Card>
              <CardContent className="p-8 text-center text-sm text-[var(--ink-muted)]">
                Select a role from the list to view and update its permission matrix.
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <RoleFormDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        roleToEdit={editingRole}
        onSuccess={(saved) => setSelectedRoleId(saved.id)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Custom Role?"
        description={
          deleteTarget
            ? `Permanently delete custom role ${deleteTarget.name} (${deleteTarget.code})? Deletion fails if the role is still assigned to active users.`
            : ''
        }
        variant="destructive"
        confirmLabel="Delete Role"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
