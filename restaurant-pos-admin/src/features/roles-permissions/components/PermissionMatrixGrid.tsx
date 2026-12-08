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
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { Permission, Role } from '@/types/rbac.types.js';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Lock, RotateCcw, Save, Search, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { rbacApi, type PermissionAssignmentMode } from '../api/rbac.api.js';

export interface PermissionMatrixGridProps {
  role: Role;
  permissions: Permission[];
  isLoadingPermissions?: boolean;
  onRoleUpdated?: (role: Role) => void;
}

export function PermissionMatrixGrid({
  role,
  permissions,
  isLoadingPermissions = false,
  onRoleUpdated,
}: PermissionMatrixGridProps) {
  const actor = useAuthStore((s) => s.user);
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<PermissionAssignmentMode>('replace');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');

  const assignedIdSet = useMemo(
    () => new Set(role.permissions.map((p) => p.id)),
    [role.permissions],
  );

  const isLockedRole =
    role.code === 'SUPER_ADMIN' ||
    Boolean(actor && !actor.isSuperAdmin && role.hierarchyLevel <= actor.highestHierarchyLevel);

  useEffect(() => {
    setMode('replace');
    setSelectedIds(role.permissions.map((p) => p.id));
  }, [role.id, role.permissions]);

  const handleModeChange = (nextMode: PermissionAssignmentMode) => {
    setMode(nextMode);
    if (nextMode === 'replace') {
      setSelectedIds(role.permissions.map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  };

  const mutation = useMutation({
    mutationFn: () =>
      rbacApi.updateRolePermissions(role.id, {
        permissionIds: selectedIds,
        mode,
      }),
    onSuccess: async (updated) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles.all });
      setMode('replace');
      setSelectedIds(updated.permissions.map((p) => p.id));
      onRoleUpdated?.(updated);
      toast.success(`Saved permissions for ${updated.name}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const filteredPermissions = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return permissions;
    return permissions.filter(
      (p) =>
        p.code.toLowerCase().includes(term) ||
        p.name.toLowerCase().includes(term) ||
        p.module.toLowerCase().includes(term) ||
        (p.description ?? '').toLowerCase().includes(term),
    );
  }, [permissions, search]);

  const groupedModules = useMemo(() => {
    const groups = new Map<string, Permission[]>();
    for (const perm of filteredPermissions) {
      const list = groups.get(perm.module);
      if (list) {
        list.push(perm);
      } else {
        groups.set(perm.module, [perm]);
      }
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filteredPermissions]);

  const diffSummary = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    if (mode === 'replace') {
      const toAdd = selectedIds.filter((id) => !assignedIdSet.has(id));
      const toRemove = role.permissions.map((p) => p.id).filter((id) => !selectedSet.has(id));
      return {
        hasChanges: toAdd.length > 0 || toRemove.length > 0,
        addCount: toAdd.length,
        removeCount: toRemove.length,
      };
    }
    if (mode === 'add') {
      const effectiveAdds = selectedIds.filter((id) => !assignedIdSet.has(id));
      return {
        hasChanges: selectedIds.length > 0,
        addCount: effectiveAdds.length,
        removeCount: 0,
      };
    }
    const effectiveRemovals = selectedIds.filter((id) => assignedIdSet.has(id));
    return {
      hasChanges: selectedIds.length > 0,
      addCount: 0,
      removeCount: effectiveRemovals.length,
    };
  }, [selectedIds, assignedIdSet, role.permissions, mode]);

  const togglePermission = (permissionId: string) => {
    setSelectedIds((prev) =>
      prev.includes(permissionId)
        ? prev.filter((id) => id !== permissionId)
        : [...prev, permissionId],
    );
  };

  const toggleModule = (modulePermissions: Permission[]) => {
    const moduleIds = modulePermissions.map((p) => p.id);
    const allChecked = moduleIds.every((id) => selectedIds.includes(id));
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !moduleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...moduleIds])));
    }
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Permission Matrix — {role.name}</span>
              <Badge variant="secondary">{role.code}</Badge>
            </CardTitle>
            <CardDescription className="mt-1">
              Scope: <strong>{role.scope}</strong> • Hierarchy Level {role.hierarchyLevel} •{' '}
              {role.permissions.length} currently assigned
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={mode}
              onValueChange={(val) => handleModeChange(val as PermissionAssignmentMode)}
              disabled={isLockedRole || mutation.isPending}
            >
              <SelectTrigger aria-label="Permission assignment mode" className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="replace">Mode: Replace</SelectItem>
                <SelectItem value="add">Mode: Add</SelectItem>
                <SelectItem value="remove">Mode: Remove</SelectItem>
              </SelectContent>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLockedRole || !diffSummary.hasChanges || mutation.isPending}
              onClick={() => handleModeChange(mode)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={isLockedRole || !diffSummary.hasChanges || mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              <Save className="size-3.5" aria-hidden="true" />
              {mutation.isPending ? 'Saving...' : 'Save Permissions'}
            </Button>
          </div>
        </div>

        {isLockedRole ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span>
              {role.code === 'SUPER_ADMIN'
                ? 'SUPER_ADMIN implicitly retains all system permissions.'
                : 'You cannot modify permissions for a role at or above your hierarchy level.'}
            </span>
          </div>
        ) : diffSummary.hasChanges ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--brand-primary)]/30 bg-[var(--brand-primary-soft)] px-3.5 py-2 text-xs text-[var(--ink-primary)]">
            <span className="font-medium">
              Pending diff ({mode.toUpperCase()}): +{diffSummary.addCount} added, -
              {diffSummary.removeCount} removed
            </span>
            <span>{selectedIds.length} permission IDs queued</span>
          </div>
        ) : null}

        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
            aria-hidden="true"
          />
          <Input
            aria-label="Filter permission matrix"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter matrix by module, code, or capability..."
            className="pl-9"
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoadingPermissions ? (
          <div className="space-y-3">
            <div className="h-20 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
            <div className="h-20 w-full animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          </div>
        ) : groupedModules.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">No permissions match your search query.</p>
        ) : (
          groupedModules.map(([moduleName, modulePerms]) => {
            const selectedInModule = modulePerms.filter((p) => selectedIds.includes(p.id)).length;
            const allChecked = modulePerms.length > 0 && selectedInModule === modulePerms.length;
            const indeterminate = selectedInModule > 0 && selectedInModule < modulePerms.length;

            return (
              <div
                key={moduleName}
                className="overflow-hidden rounded-xl border border-[var(--border-subtle)]"
              >
                <div className="flex items-center justify-between bg-[var(--surface-muted)] px-4 py-1.5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold capitalize text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      disabled={isLockedRole || mutation.isPending}
                      checked={allChecked}
                      ref={(el) => {
                        if (el) el.indeterminate = indeterminate;
                      }}
                      onChange={() => toggleModule(modulePerms)}
                      className="size-4 accent-[var(--brand-primary)] disabled:cursor-not-allowed"
                    />
                    <span>{moduleName}</span>
                  </label>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {selectedInModule} / {modulePerms.length}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 p-3 md:grid-cols-2">
                  {modulePerms.map((perm) => {
                    const checked = selectedIds.includes(perm.id);
                    const wasAssigned = assignedIdSet.has(perm.id);
                    const showAddedBadge =
                      (mode === 'replace' && checked && !wasAssigned) ||
                      (mode === 'add' && checked && !wasAssigned);
                    const showRemovedBadge =
                      (mode === 'replace' && !checked && wasAssigned) ||
                      (mode === 'remove' && checked && wasAssigned);

                    return (
                      <label
                        key={perm.id}
                        className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 hover:bg-[var(--surface-muted)]/50"
                      >
                        <input
                          type="checkbox"
                          disabled={isLockedRole || mutation.isPending}
                          checked={checked}
                          onChange={() => togglePermission(perm.id)}
                          className="mt-1 size-4 shrink-0 accent-[var(--brand-primary)] disabled:cursor-not-allowed"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-[var(--ink-primary)]">
                              {perm.name}
                            </span>
                            {showAddedBadge ? <Badge variant="success">+ Adding</Badge> : null}
                            {showRemovedBadge ? <Badge variant="danger">- Removing</Badge> : null}
                          </div>
                          <div className="text-xs text-[var(--ink-muted)]">
                            <code>{perm.code}</code>
                          </div>
                          {perm.description ? (
                            <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                              {perm.description}
                            </p>
                          ) : null}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
