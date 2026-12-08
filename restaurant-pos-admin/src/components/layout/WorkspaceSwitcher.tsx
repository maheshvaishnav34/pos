import { Button } from '@/components/ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.js';
import { PERMISSIONS, type PermissionCode } from '@/config/permissions.js';
import { hasAnyPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { BarChart3, ChefHat, ChevronDown, LayoutDashboard, Receipt, Table2 } from 'lucide-react';
import { Link, useLocation } from 'react-router';

interface WorkspaceOption {
  id: string;
  label: string;
  subtitle: string;
  to: string;
  icon: typeof LayoutDashboard;
  permissions: PermissionCode[];
  matchPrefixes: string[];
}

const WORKSPACES: WorkspaceOption[] = [
  {
    id: 'back-office',
    label: 'Back Office & Admin',
    subtitle: 'Menu, Inventory, Staff & Reports',
    to: '/dashboard',
    icon: LayoutDashboard,
    permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.MENU_VIEW, PERMISSIONS.INVENTORY_VIEW],
    matchPrefixes: ['/dashboard', '/menu', '/inventory', '/staff', '/reports', '/settings', '/crm'],
  },
  {
    id: 'pos-billing',
    label: 'POS Billing Terminal',
    subtitle: '3-click counter orders & Cashier',
    to: '/pos',
    icon: Receipt,
    permissions: [PERMISSIONS.ORDERS_CREATE, PERMISSIONS.PAYMENTS_VIEW],
    matchPrefixes: ['/pos', '/orders', '/cashier'],
  },
  {
    id: 'captain-floor',
    label: 'Captain & Floor',
    subtitle: 'Table-side ordering, Floor Canvas & QR',
    to: '/captain',
    icon: Table2,
    permissions: [PERMISSIONS.TABLES_VIEW, PERMISSIONS.ORDERS_CREATE],
    matchPrefixes: ['/tables', '/captain'],
  },
  {
    id: 'kitchen-kds',
    label: 'Kitchen KDS Wall',
    subtitle: 'Fullscreen live KOT display',
    to: '/kitchen/display',
    icon: ChefHat,
    permissions: [PERMISSIONS.KITCHEN_VIEW_KOT],
    matchPrefixes: ['/kitchen'],
  },
  {
    id: 'owner-rollup',
    label: 'Owner Head-Office',
    subtitle: 'Multi-outlet consolidated rollup',
    to: '/consolidated',
    icon: BarChart3,
    permissions: [PERMISSIONS.CONSOLIDATED_VIEW, PERMISSIONS.PLATFORM_ADMIN],
    matchPrefixes: ['/consolidated', '/platform'],
  },
];

export function WorkspaceSwitcher() {
  const user = useAuthStore((s) => s.user);
  const { pathname } = useLocation();

  const available = WORKSPACES.filter((ws) => hasAnyPermission(user, ws.permissions));
  if (available.length <= 1) return null;

  const active =
    available.find((ws) => ws.matchPrefixes.some((p) => pathname.startsWith(p))) ?? available[0];
  const ActiveIcon = active?.icon ?? LayoutDashboard;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="hidden h-9 gap-1.5 rounded-xl border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 text-xs font-semibold md:inline-flex"
        >
          <ActiveIcon className="size-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span className="max-w-32 truncate">{active?.label ?? 'Workspace'}</span>
          <ChevronDown className="size-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
          Switch Workspace
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {available.map((ws) => {
          const Icon = ws.icon;
          const isCurrent = active?.id === ws.id;
          return (
            <DropdownMenuItem key={ws.id} asChild>
              <Link
                to={ws.to}
                className={`flex items-start gap-2.5 py-2 ${isCurrent ? 'bg-[var(--brand-primary-soft)]' : ''}`}
              >
                <Icon
                  className="mt-0.5 size-4 shrink-0 text-[var(--brand-primary)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--ink-primary)]">{ws.label}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]">{ws.subtitle}</p>
                </div>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
