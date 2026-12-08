import { Button } from '@/components/ui/button.js';
import { apiGet } from '@/lib/api-client.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import type { PaginatedResult } from '@/types/api.types.js';
import type { Business } from '@/types/business.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import { useQuery } from '@tanstack/react-query';
import { Building2, Plus, Store } from 'lucide-react';
import { Link } from 'react-router';

export function TenantScopeRequiredNotice({
  scope,
  moduleName,
}: {
  scope: 'outlet' | 'business';
  moduleName: string;
}) {
  const user = useAuthStore((s) => s.user);
  const selectedBusinessId = useTenantStore((s) => s.selectedBusinessId);
  const setSelectedBusinessId = useTenantStore((s) => s.setSelectedBusinessId);
  const setSelectedOutletId = useTenantStore((s) => s.setSelectedOutletId);

  const businessesQuery = useQuery({
    queryKey: queryKeys.businesses.list({ scope: 'notice', limit: 20 }),
    queryFn: () => apiGet<PaginatedResult<Business>>('/businesses?limit=20'),
    enabled: Boolean(user && scope === 'business'),
    staleTime: 60_000,
  });

  const outletsQuery = useQuery({
    queryKey: queryKeys.outlets.list({
      scope: 'notice',
      businessId: selectedBusinessId ?? undefined,
      limit: 50,
    }),
    queryFn: () =>
      apiGet<PaginatedResult<Outlet>>(
        selectedBusinessId
          ? `/businesses/${selectedBusinessId}/outlets?limit=50`
          : '/outlets?limit=50',
      ),
    enabled: Boolean(user && scope === 'outlet'),
    staleTime: 60_000,
  });

  if (scope === 'business') {
    const businesses = businessesQuery.data?.items ?? [];
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] px-6 py-12 text-center">
        <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)]">
          <Building2 className="size-6" aria-hidden="true" />
        </div>
        <h3 className="text-base font-semibold text-[var(--ink-primary)]">
          Select a Business to Continue
        </h3>
        <p className="mt-1 max-w-md text-sm text-[var(--ink-muted)]">
          Choose a specific business below or from the top bar switcher to load {moduleName}.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {businesses.length > 0 ? (
            businesses.map((b) => (
              <Button
                key={b.id}
                type="button"
                size="sm"
                onClick={() => setSelectedBusinessId(b.id)}
              >
                {b.businessName}
              </Button>
            ))
          ) : (
            <Button type="button" size="sm" asChild>
              <Link to="/businesses">
                <Plus className="size-4" aria-hidden="true" />
                Create First Business
              </Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  const outlets = outletsQuery.data?.items ?? [];
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface-card)] px-6 py-12 text-center">
      <div className="mb-3 flex size-12 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--ink-muted)]">
        <Store className="size-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[var(--ink-primary)]">
        Select an Outlet to Continue
      </h3>
      <p className="mt-1 max-w-md text-sm text-[var(--ink-muted)]">
        Choose an outlet below or from the top bar switcher to operate {moduleName}.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {outlets.length > 0 ? (
          outlets.map((o) => (
            <Button
              key={o.id}
              type="button"
              size="sm"
              onClick={() => {
                if (!selectedBusinessId && o.businessId) {
                  setSelectedBusinessId(o.businessId);
                }
                setSelectedOutletId(o.id);
              }}
            >
              {o.outletName} ({o.outletCode})
            </Button>
          ))
        ) : (
          <Button type="button" size="sm" asChild>
            <Link to="/outlets">
              <Plus className="size-4" aria-hidden="true" />
              Create First Outlet
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
