import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { apiGet } from '@/lib/api-client.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { Business } from '@/types/business.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import { useQuery } from '@tanstack/react-query';
import { Building2, Store } from 'lucide-react';
import { useMemo } from 'react';

const ALL_VALUE = '__ALL__';

export function OutletBusinessSwitcher() {
  const user = useAuthStore((s) => s.user);
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const selectedOutletId = useTenantStore((s) => s.selectedOutletId);
  const setSelectedBusinessId = useTenantStore((s) => s.setSelectedBusinessId);
  const setSelectedOutletId = useTenantStore((s) => s.setSelectedOutletId);

  const canListBusinesses = hasPermission(user, PERMISSIONS.BUSINESSES_VIEW);
  const canListOutlets = hasPermission(user, PERMISSIONS.OUTLETS_VIEW);

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'switcher', limit: 50 }),
    queryFn: () => apiGet<PaginatedResult<Business>>('/businesses?limit=50'),
    enabled: Boolean(user) && canListBusinesses,
    staleTime: 60_000,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({
      scope: 'switcher',
      businessId: selectedBusinessId ?? undefined,
      limit: 100,
    }),
    queryFn: () =>
      apiGet<PaginatedResult<Outlet>>(
        selectedBusinessId
          ? `/businesses/${selectedBusinessId}/outlets?limit=100`
          : '/outlets?limit=100',
      ),
    enabled: Boolean(user) && canListOutlets,
    staleTime: 60_000,
  });

  const businessOptions = useMemo(() => {
    if (businessesQuery.data?.items) {
      return businessesQuery.data.items.map((b) => ({
        id: b.id,
        label: b.businessName,
        code: b.businessCode,
      }));
    }
    if (!user) return [];
    return user.businesses
      .filter((b) => b.isActive)
      .map((b) => ({
        id: b.businessId,
        label: `Business ${b.businessId.slice(0, 8)}`,
        code: b.isOwner ? 'OWNER' : 'MEMBER',
      }));
  }, [businessesQuery.data, user]);

  const outletOptions = useMemo(() => {
    if (outletsQuery.data?.items) {
      return outletsQuery.data.items.map((o) => ({
        id: o.id,
        label: o.outletName,
        code: o.outletCode,
        businessId: o.businessId,
      }));
    }
    if (!user) return [];
    return user.outlets
      .filter((o) => o.isActive && (!selectedBusinessId || o.businessId === selectedBusinessId))
      .map((o) => ({
        id: o.outletId,
        label: `Outlet ${o.outletId.slice(0, 8)}`,
        code: 'ASSIGNED',
        businessId: o.businessId,
      }));
  }, [outletsQuery.data, user, selectedBusinessId]);

  if (!user) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5">
        <Building2 className="hidden size-4 text-[var(--ink-muted)] sm:block" aria-hidden="true" />
        <Select
          value={selectedBusinessId ?? ALL_VALUE}
          onValueChange={(value) => setSelectedBusinessId(value === ALL_VALUE ? null : value)}
        >
          <SelectTrigger
            aria-label="Select business scope"
            className="w-44 bg-[var(--surface-card)]"
          >
            <SelectValue placeholder="All Businesses" />
          </SelectTrigger>
          <SelectContent>
            {user.isSuperAdmin || businessOptions.length > 1 ? (
              <SelectItem value={ALL_VALUE}>All Authorized Businesses</SelectItem>
            ) : null}
            {businessOptions.map((biz) => (
              <SelectItem key={biz.id} value={biz.id}>
                {biz.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center gap-1.5">
        <Store className="hidden size-4 text-[var(--ink-muted)] sm:block" aria-hidden="true" />
        <Select
          value={selectedOutletId ?? ALL_VALUE}
          onValueChange={(value) => setSelectedOutletId(value === ALL_VALUE ? null : value)}
        >
          <SelectTrigger aria-label="Select outlet scope" className="w-44 bg-[var(--surface-card)]">
            <SelectValue placeholder="All Outlets" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_VALUE}>All Authorized Outlets</SelectItem>
            {outletOptions.map((outlet) => (
              <SelectItem key={outlet.id} value={outlet.id}>
                {outlet.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
