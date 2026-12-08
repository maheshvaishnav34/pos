import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { businessesApi } from '@/features/businesses/api/businesses.api.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { rbacApi } from '@/features/roles-permissions/api/rbac.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { Role, User } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { usersApi } from '../api/users.api.js';
import { type ScopedRoleDraftRow, validateScopedRoleAssignments } from '../schemas/user.schema.js';

export interface ScopedRoleAssignmentsPanelProps {
  user: User;
}

export function ScopedRoleAssignmentsPanel({ user }: ScopedRoleAssignmentsPanelProps) {
  const actor = useAuthStore((s) => s.user);
  const canManageRoles = hasPermission(actor, PERMISSIONS.ROLES_MANAGE);
  const canViewBusinesses = hasPermission(actor, PERMISSIONS.BUSINESSES_VIEW);
  const canViewOutlets = hasPermission(actor, PERMISSIONS.OUTLETS_VIEW);
  const queryClient = useQueryClient();

  const [rows, setRows] = useState<ScopedRoleDraftRow[]>([]);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    setRows(
      user.roles.map((r, index) => ({
        rowKey: `${r.roleId}-${r.businessId ?? 'none'}-${r.outletId ?? 'none'}-${index}`,
        roleId: r.roleId,
        businessId: r.businessId ?? '',
        outletId: r.outletId ?? '',
      })),
    );
    setRowErrors({});
    setServerError(null);
  }, [user]);

  const rolesQuery = useQuery({
    queryKey: queryKeys.roles.list({ scope: 'user-assign', limit: 100 }),
    queryFn: () => rbacApi.listRoles({ limit: 100 }),
    enabled: canManageRoles,
    staleTime: 60_000,
  });

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'user-role-scope', limit: 50 }),
    queryFn: () => businessesApi.list({ limit: 50 }),
    enabled: canViewBusinesses,
    staleTime: 60_000,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({ scope: 'user-role-scope', limit: 100 }),
    queryFn: () => outletsApi.list({ limit: 100 }),
    enabled: canViewOutlets,
    staleTime: 60_000,
  });

  const assignableRoles = useMemo(() => {
    const items = rolesQuery.data?.items ?? [];
    if (!actor || actor.isSuperAdmin) return items;
    return items.filter(
      (role) => role.scope !== 'PLATFORM' && role.hierarchyLevel > actor.highestHierarchyLevel,
    );
  }, [rolesQuery.data, actor]);

  const rolesById = useMemo(
    () => new Map<string, Role>((rolesQuery.data?.items ?? []).map((r) => [r.id, r])),
    [rolesQuery.data],
  );

  const businessOptions = useMemo(() => {
    if (businessesQuery.data?.items) {
      return businessesQuery.data.items.map((b) => ({ id: b.id, label: b.businessName }));
    }
    return user.businesses.map((b) => ({ id: b.businessId, label: b.businessName }));
  }, [businessesQuery.data, user.businesses]);

  const outletOptions = useMemo(() => {
    if (outletsQuery.data?.items) {
      return outletsQuery.data.items.map((o) => ({
        id: o.id,
        businessId: o.businessId,
        label: `${o.outletName} (${o.outletCode})`,
      }));
    }
    return user.outlets.map((o) => ({
      id: o.outletId,
      businessId: o.businessId,
      label: `${o.outletName} (${o.outletCode})`,
    }));
  }, [outletsQuery.data, user.outlets]);

  const saveMutation = useMutation({
    mutationFn: (payload: ReturnType<typeof validateScopedRoleAssignments>['payload']) =>
      usersApi.assignRoles(user.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
      toast.success(`Updated role assignments for ${user.name}`);
    },
    onError: (err) => {
      setServerError(parseApiError(err).message);
    },
  });

  const addRow = () => {
    const defaultRole = assignableRoles[0] ?? rolesQuery.data?.items[0];
    setRows((prev) => [
      ...prev,
      {
        rowKey: crypto.randomUUID(),
        roleId: defaultRole?.id ?? '',
        businessId: businessOptions[0]?.id ?? '',
        outletId: outletOptions[0]?.id ?? '',
      },
    ]);
  };

  const handleSave = () => {
    setServerError(null);
    const result = validateScopedRoleAssignments(rows, rolesById);
    if (!result.valid) {
      setRowErrors(result.errors);
      return;
    }
    setRowErrors({});
    saveMutation.mutate(result.payload);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            Scoped Role Assignments
          </CardTitle>
          <CardDescription>
            Assign PLATFORM, BUSINESS, or OUTLET roles matching each role&apos;s authorization
            scope.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={saveMutation.isPending}
          onClick={addRow}
        >
          <Plus className="size-4" aria-hidden="true" />
          Add Role Assignment
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {!canManageRoles ? (
          <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3.5 py-2.5 text-xs text-[var(--ink-secondary)]">
            <Lock className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Your account lacks <code>roles.manage</code>, so the full role directory is hidden.
              You can still remove existing assignments or specify an authorized role UUID.
            </span>
          </div>
        ) : null}

        {serverError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/30 bg-[var(--status-danger-bg)] p-3 text-sm text-[var(--status-danger)]"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{serverError}</span>
          </div>
        ) : null}

        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-sm text-[var(--ink-muted)]">
            No roles currently assigned. Add a scoped role above or clear all assignments and save.
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              const matchedRole = rolesById.get(row.roleId);
              const existingMeta = user.roles.find((r) => r.roleId === row.roleId);
              const effectiveScope = matchedRole?.scope ?? existingMeta?.scope;

              return (
                <div
                  key={row.rowKey}
                  className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4"
                >
                  <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-12">
                    <div className="md:col-span-5">
                      <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                        Role {effectiveScope ? `(${effectiveScope})` : ''}
                      </label>
                      {canManageRoles && assignableRoles.length > 0 ? (
                        <select
                          aria-label="Role selector"
                          value={row.roleId}
                          onChange={(e) => {
                            const nextRoleId = e.target.value;
                            setRows((prev) =>
                              prev.map((item) =>
                                item.rowKey === row.rowKey ? { ...item, roleId: nextRoleId } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm text-[var(--ink-primary)]"
                        >
                          <option value="">Select a role...</option>
                          {existingMeta &&
                          !assignableRoles.some((r) => r.id === existingMeta.roleId) ? (
                            <option value={existingMeta.roleId}>
                              {existingMeta.name} ({existingMeta.scope})
                            </option>
                          ) : null}
                          {assignableRoles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name} ({role.scope} • Lvl {role.hierarchyLevel})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Input
                          aria-label="Role UUID"
                          value={row.roleId}
                          onChange={(e) => {
                            const nextRoleId = e.target.value;
                            setRows((prev) =>
                              prev.map((item) =>
                                item.rowKey === row.rowKey ? { ...item, roleId: nextRoleId } : item,
                              ),
                            );
                          }}
                          placeholder={existingMeta?.name ?? 'Paste role UUID'}
                        />
                      )}
                    </div>

                    <div className="md:col-span-6">
                      {effectiveScope === 'PLATFORM' ? (
                        <div className="flex min-h-9 items-center">
                          <Badge variant="info">Platform-Wide Scope (No Tenant Restriction)</Badge>
                        </div>
                      ) : effectiveScope === 'BUSINESS' ? (
                        <>
                          <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                            Business Scope <span className="text-[var(--brand-primary)]">*</span>
                          </label>
                          <select
                            aria-label="Business scope"
                            value={row.businessId}
                            onChange={(e) => {
                              const nextBiz = e.target.value;
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.rowKey === row.rowKey
                                    ? { ...item, businessId: nextBiz, outletId: '' }
                                    : item,
                                ),
                              );
                            }}
                            className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm text-[var(--ink-primary)]"
                          >
                            <option value="">Select business...</option>
                            {businessOptions.map((biz) => (
                              <option key={biz.id} value={biz.id}>
                                {biz.label}
                              </option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <>
                          <label className="mb-1 block text-xs font-medium text-[var(--ink-muted)]">
                            Outlet Scope{' '}
                            {effectiveScope === 'OUTLET' ? (
                              <span className="text-[var(--brand-primary)]">*</span>
                            ) : null}
                          </label>
                          <select
                            aria-label="Outlet scope"
                            value={row.outletId}
                            onChange={(e) => {
                              const nextOutlet = e.target.value;
                              const found = outletOptions.find((o) => o.id === nextOutlet);
                              setRows((prev) =>
                                prev.map((item) =>
                                  item.rowKey === row.rowKey
                                    ? {
                                        ...item,
                                        outletId: nextOutlet,
                                        businessId: found?.businessId ?? '',
                                      }
                                    : item,
                                ),
                              );
                            }}
                            className="min-h-9 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm text-[var(--ink-primary)]"
                          >
                            <option value="">Select outlet...</option>
                            {outletOptions.map((outlet) => (
                              <option key={outlet.id} value={outlet.id}>
                                {outlet.label}
                              </option>
                            ))}
                          </select>
                        </>
                      )}
                    </div>

                    <div className="flex justify-end md:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Remove role assignment row"
                        onClick={() =>
                          setRows((prev) => prev.filter((item) => item.rowKey !== row.rowKey))
                        }
                      >
                        <Trash2 className="size-4 text-[var(--status-danger)]" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {rowErrors[row.rowKey] ? (
                    <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                      {rowErrors[row.rowKey]}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" disabled={saveMutation.isPending} onClick={handleSave}>
            {saveMutation.isPending ? 'Saving Role Assignments...' : 'Save Role Assignments'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
