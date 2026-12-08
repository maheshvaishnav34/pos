import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { Outlet } from '@/types/outlet.types.js';
import type { User } from '@/types/rbac.types.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckSquare, Store } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { usersApi } from '../api/users.api.js';

export interface UserOutletAccessPanelProps {
  user: User;
}

export function UserOutletAccessPanel({ user }: UserOutletAccessPanelProps) {
  const actor = useAuthStore((s) => s.user);
  const canViewOutlets = hasPermission(actor, PERMISSIONS.OUTLETS_VIEW);
  const queryClient = useQueryClient();

  const [selectedOutletIds, setSelectedOutletIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedOutletIds(user.outlets.filter((o) => o.isActive).map((o) => o.outletId));
  }, [user]);

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({ scope: 'user-outlet-panel', limit: 100 }),
    queryFn: () => outletsApi.list({ limit: 100 }),
    enabled: canViewOutlets,
    staleTime: 60_000,
  });

  const groupedByBusiness = useMemo(() => {
    const map = new Map<string, { businessName: string; outlets: Outlet[] }>();
    const items = outletsQuery.data?.items ?? [];

    for (const outlet of items) {
      const groupName =
        outlet.business?.businessName ?? `Business ${outlet.businessId.slice(0, 8)}`;
      const existing = map.get(outlet.businessId);
      if (existing) {
        existing.outlets.push(outlet);
      } else {
        map.set(outlet.businessId, { businessName: groupName, outlets: [outlet] });
      }
    }

    if (items.length === 0 && user.outlets.length > 0) {
      for (const assigned of user.outlets) {
        const matchingBiz = user.businesses.find((b) => b.businessId === assigned.businessId);
        const existing = map.get(assigned.businessId);
        const fallbackOutlet: Outlet = {
          id: assigned.outletId,
          businessId: assigned.businessId,
          outletName: assigned.outletName,
          outletCode: assigned.outletCode,
          outletType: null,
          email: null,
          phone: null,
          address: null,
          city: null,
          state: null,
          country: null,
          postalCode: null,
          gstin: null,
          openingTime: null,
          closingTime: null,
          timezone: null,
          status: assigned.isActive ? 'ACTIVE' : 'INACTIVE',
          isActive: assigned.isActive,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        };
        if (existing) {
          existing.outlets.push(fallbackOutlet);
        } else {
          map.set(assigned.businessId, {
            businessName:
              matchingBiz?.businessName ?? `Business ${assigned.businessId.slice(0, 8)}`,
            outlets: [fallbackOutlet],
          });
        }
      }
    }

    return Array.from(map.entries());
  }, [outletsQuery.data, user]);

  const saveMutation = useMutation({
    mutationFn: (outletIds: string[]) => usersApi.assignOutlets(user.id, outletIds),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.outlets.all }),
      ]);
      toast.success(`Updated outlet access for ${user.name}`);
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const toggleOutlet = (outletId: string) => {
    setSelectedOutletIds((prev) =>
      prev.includes(outletId) ? prev.filter((id) => id !== outletId) : [...prev, outletId],
    );
  };

  const toggleGroup = (outlets: Outlet[]) => {
    const groupIds = outlets.map((o) => o.id);
    const allSelected = groupIds.every((id) => selectedOutletIds.includes(id));
    if (allSelected) {
      setSelectedOutletIds((prev) => prev.filter((id) => !groupIds.includes(id)));
    } else {
      setSelectedOutletIds((prev) => Array.from(new Set([...prev, ...groupIds])));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Store className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          Outlet Access Matrix
        </CardTitle>
        <CardDescription>
          Control which restaurant branches {user.name} can sign into and manage.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {groupedByBusiness.length === 0 ? (
          <p className="text-sm text-[var(--ink-muted)]">
            No outlets available in your authorized scope.
          </p>
        ) : (
          groupedByBusiness.map(([businessId, group]) => {
            const selectedInGroup = group.outlets.filter((o) =>
              selectedOutletIds.includes(o.id),
            ).length;
            const allChecked = group.outlets.length > 0 && selectedInGroup === group.outlets.length;
            const indeterminate = selectedInGroup > 0 && selectedInGroup < group.outlets.length;

            return (
              <div
                key={businessId}
                className="overflow-hidden rounded-xl border border-[var(--border-subtle)]"
              >
                <div className="flex items-center justify-between bg-[var(--surface-muted)] px-4 py-2">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--ink-primary)]">
                    <input
                      type="checkbox"
                      checked={allChecked}
                      ref={(el) => {
                        if (el) el.indeterminate = indeterminate;
                      }}
                      onChange={() => toggleGroup(group.outlets)}
                      className="size-4 accent-[var(--brand-primary)]"
                    />
                    <span>{group.businessName}</span>
                  </label>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {selectedInGroup} / {group.outlets.length} selected
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-2">
                  {group.outlets.map((outlet) => {
                    const checked = selectedOutletIds.includes(outlet.id);
                    return (
                      <label
                        key={outlet.id}
                        className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 hover:bg-[var(--surface-muted)]/50"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOutlet(outlet.id)}
                            className="size-4 accent-[var(--brand-primary)]"
                          />
                          <div>
                            <div className="text-sm font-medium text-[var(--ink-primary)]">
                              {outlet.outletName}
                            </div>
                            <div className="text-xs text-[var(--ink-muted)]">
                              <code>{outlet.outletCode}</code>
                            </div>
                          </div>
                        </div>
                        <StatusBadge status={outlet.status} />
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          <span className="text-xs text-[var(--ink-muted)] tabular-nums">
            {selectedOutletIds.length} outlet(s) selected
          </span>
          <Button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate(selectedOutletIds)}
          >
            <CheckSquare className="size-4" aria-hidden="true" />
            {saveMutation.isPending ? 'Saving Outlet Access...' : 'Save Outlet Access'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
