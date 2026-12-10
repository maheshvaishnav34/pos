import { ADMIN_NAVIGATION, type NavChildItem, type NavItem } from '@/app/navigation.js';
import { cn } from '@/lib/cn.js';
import { hasAnyPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useUiStore } from '@/stores/ui.store.js';
import { ChefHat, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';

function isPathMatch(pathname: string, target: string): boolean {
  if (pathname === target) return true;
  if (target === '/') return false;
  return pathname.startsWith(`${target}/`);
}

function getVisibleChildren(item: NavItem, user: ReturnType<typeof useAuthStore.getState>['user']): NavChildItem[] {
  if (!item.children) return [];
  return item.children.filter(
    (child) => !child.requiredPermissions || hasAnyPermission(user, child.requiredPermissions),
  );
}

function isSectionRouteActive(
  pathname: string,
  item: NavItem,
  visibleChildren: NavChildItem[],
): boolean {
  if (isPathMatch(pathname, item.to)) return true;
  return visibleChildren.some((child) => isPathMatch(pathname, child.to));
}

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const baseId = useId();

  const visibleItems: NavItem[] = useMemo(
    () =>
      ADMIN_NAVIGATION.filter(
        (item) => !item.requiredPermissions || hasAnyPermission(user, item.requiredPermissions),
      ),
    [user],
  );

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  // Auto-expand whichever section matches the active route while keeping user toggles intact
  useEffect(() => {
    const activeItem = visibleItems.find((item) =>
      isSectionRouteActive(location.pathname, item, getVisibleChildren(item, user)),
    );
    if (activeItem?.children?.length) {
      setExpandedSections((prev) =>
        prev[activeItem.id] === true ? prev : { ...prev, [activeItem.id]: true },
      );
    }
  }, [location.pathname, visibleItems, user]);

  const toggleSection = (sectionId: string, currentlyOpen: boolean) => {
    setExpandedSections((prev) => ({ ...prev, [sectionId]: !currentlyOpen }));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-[var(--border-subtle)] px-4',
          collapsed ? 'justify-center px-2' : 'gap-3 pr-11',
        )}
      >
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2"
          title="Restaurant POS Dashboard"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] shadow-xs">
            <ChefHat className="size-5" aria-hidden="true" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-[var(--ink-primary)]">
                Restaurant POS
              </p>
              <p className="truncate text-[11px] font-medium text-[var(--ink-muted)]">
                Admin Command Center
              </p>
            </div>
          ) : null}
        </Link>
      </div>

      <nav
        aria-label="Primary"
        className={cn('pos-sidebar-nav flex-1 px-2.5 py-3', !collapsed && '[scrollbar-gutter:stable]')}
      >
        <ul className="space-y-0.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const visibleChildren = getVisibleChildren(item, user);
            const hasChildren = !collapsed && visibleChildren.length > 0;
            const isSectionActive = isSectionRouteActive(location.pathname, item, visibleChildren);
            const isExpanded =
              expandedSections[item.id] ?? isSectionActive;
            const submenuId = `${baseId}-submenu-${item.id}`;

            return (
              <li key={item.id}>
                <div className="flex items-center gap-1">
                  <NavLink
                    to={item.to}
                    end={hasChildren}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm font-medium transition-colors',
                        isActive || isSectionActive
                          ? 'bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]/20'
                          : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]',
                        collapsed && 'justify-center px-2',
                      )
                    }
                  >
                    <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                    {!collapsed ? <span className="truncate">{item.label}</span> : null}
                  </NavLink>

                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={() => toggleSection(item.id, isExpanded)}
                      aria-expanded={isExpanded}
                      aria-controls={submenuId}
                      aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${item.label} menu`}
                      className={cn(
                        'inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]',
                        isSectionActive && 'text-[var(--brand-primary)]',
                      )}
                    >
                      <ChevronDown
                        className={cn(
                          'size-3.5 transition-transform duration-150',
                          isExpanded && 'rotate-180',
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  ) : null}
                </div>

                {hasChildren && isExpanded ? (
                  <ul
                    id={submenuId}
                    className="mt-1 ml-5 space-y-0.5 border-l border-[var(--border-subtle)] pl-2.5"
                  >
                    {visibleChildren.map((child) => {
                      const hasMoreSpecificSibling = visibleChildren.some(
                        (other) => other.to !== child.to && other.to.startsWith(`${child.to}/`),
                      );

                      return (
                        <li key={child.to}>
                          <NavLink
                            to={child.to}
                            end={hasMoreSpecificSibling}
                            onClick={onNavigate}
                            className={({ isActive }) =>
                              cn(
                                'flex min-h-8 items-center gap-2 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                                isActive
                                  ? 'border-l-2 border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/60 font-semibold text-[var(--brand-primary)]'
                                  : 'text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]/60 hover:text-[var(--ink-primary)]',
                              )
                            }
                          >
                            <span className="truncate">{child.label}</span>
                          </NavLink>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const mobileNavOpen = useUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUiStore((s) => s.setMobileNavOpen);
  const mobileDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    if (mobileNavOpen && !dialog.open) {
      dialog.showModal();
    } else if (!mobileNavOpen && dialog.open) {
      dialog.close();
    }
  }, [mobileNavOpen]);

  useEffect(() => {
    const dialog = mobileDialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      setMobileNavOpen(false);
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [setMobileNavOpen]);

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 z-40 hidden h-dvh shrink-0 self-start border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="absolute top-5 -right-3 z-50 flex size-6 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)] shadow-sm transition-colors hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          )}
        </button>
      </aside>

      <dialog
        ref={mobileDialogRef}
        id="mobile-navigation-drawer"
        aria-label="Mobile navigation"
        onClick={(e) => {
          if (e.target === mobileDialogRef.current) {
            setMobileNavOpen(false);
          }
        }}
        className="m-0 h-dvh max-h-dvh w-72 max-w-[85vw] border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] p-0 text-[var(--ink-primary)] shadow-2xl"
      >
        <div className="relative h-full">
          <button
            type="button"
            autoFocus
            aria-label="Close navigation menu"
            onClick={() => setMobileNavOpen(false)}
            className="absolute top-3.5 right-3 z-10 inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
          <SidebarContent collapsed={false} onNavigate={() => setMobileNavOpen(false)} />
        </div>
      </dialog>
    </>
  );
}
