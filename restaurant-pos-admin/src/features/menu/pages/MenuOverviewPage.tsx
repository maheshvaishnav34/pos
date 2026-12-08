import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { formatInTimezone } from '@/lib/date.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  FileSpreadsheet,
  FolderTree,
  GitBranch,
  Layers,
  Share2,
  Tags,
  UtensilsCrossed,
} from 'lucide-react';
import { Link } from 'react-router';
import { menuApi } from '../api/menu.api.js';

const STUDIO_LINKS = [
  {
    title: 'Categories',
    description: 'Organize menu hierarchy & drag-reorder display order.',
    to: '/menu/categories',
    icon: FolderTree,
  },
  {
    title: 'Items & Variants',
    description: 'Manage dishes, SKU/short codes, variants & 1-click ON/OFF.',
    to: '/menu/items',
    icon: UtensilsCrossed,
  },
  {
    title: 'Modifiers & Combos',
    description: 'Configure spice levels, add-ons, and combo meal builders.',
    to: '/menu/modifiers',
    icon: Layers,
  },
  {
    title: 'Pricing & Schedules',
    description: 'Set channel pricing overrides and happy-hour time slots.',
    to: '/menu/pricing',
    icon: Clock,
  },
  {
    title: 'Channels & Outlet Menus',
    description: 'Manage Dine-In, Takeaway, Delivery, QR & Aggregator menus.',
    to: '/menu/channels',
    icon: Share2,
  },
  {
    title: 'Import & Export',
    description: 'Bulk CSV/JSON menu import preview and catalog export.',
    to: '/menu/import-export',
    icon: FileSpreadsheet,
  },
  {
    title: 'Versioning & Publish',
    description: 'Create snapshots and push menu updates to selected outlets.',
    to: '/menu/versions',
    icon: GitBranch,
  },
];

export function MenuOverviewPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);

  const summaryQuery = useQuery({
    queryKey: menuApi ? queryKeys.menu.summary(businessId ?? undefined) : ['menu', 'summary'],
    queryFn: () => menuApi.getSummary(businessId!),
    enabled: Boolean(businessId),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Menu Studio"
          description="Centralized catalog, variants, pricing & outlet publishing."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Studio" />
      </div>
    );
  }

  const s = summaryQuery.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Studio Overview"
        description="Manage master catalog, dietary tags, channel pricing, and head-office outlet menu publishing."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">Categories</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">{s?.categoriesCount ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">
            Active Items & Variants
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {s?.activeItemsCount ?? 0}{' '}
            <span className="text-sm font-normal text-[var(--ink-muted)]">
              ({s?.variantsCount ?? 0} variants)
            </span>
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">
            Modifiers & Combos
          </p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {s?.modifierGroupsCount ?? 0} groups • {s?.combosCount ?? 0} combos
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase text-[var(--ink-muted)]">
              Published Version
            </p>
            <Tags className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          </div>
          {s?.latestPublishedVersion ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold">v{s.latestPublishedVersion.versionNumber}</span>
                <StatusBadge status="ACTIVE" />
              </div>
              <p className="text-xs text-[var(--ink-muted)]">
                {formatInTimezone(s.latestPublishedVersion.publishedAt)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[var(--ink-muted)]">No version published yet</p>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {STUDIO_LINKS.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-sm transition hover:border-[var(--brand-primary)]"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--brand-primary)]/10 text-[var(--brand-primary)]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <h2 className="font-bold text-[var(--ink-primary)] group-hover:text-[var(--brand-primary)]">
                  {card.title}
                </h2>
              </div>
              <p className="mt-2.5 text-xs text-[var(--ink-secondary)]">{card.description}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
