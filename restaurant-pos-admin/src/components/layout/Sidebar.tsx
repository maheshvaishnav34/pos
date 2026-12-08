import { ADMIN_NAVIGATION, type NavItem } from '@/app/navigation.js';
import { cn } from '@/lib/cn.js';
import { hasAnyPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useUiStore } from '@/stores/ui.store.js';
import { ChevronLeft, ChevronRight, ChefHat, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router';

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  const visibleItems: NavItem[] = ADMIN_NAVIGATION.filter(
    (item) => !item.requiredPermissions || hasAnyPermission(user, item.requiredPermissions),
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-[var(--border-subtle)] px-4">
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
      </div>

      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isSectionActive =
              location.pathname === item.to ||
              (item.to !== '/' && location.pathname.startsWith(`${item.to}/`));

            return (
              <li key={item.id}>
                <NavLink
                  to={item.to}
                  end={item.to === '/menu'}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                      isActive || isSectionActive
                        ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink-primary)]',
                      collapsed && 'justify-center px-2',
                    )
                  }
                >
                  <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                </NavLink>

                {!collapsed && item.children && isSectionActive ? (
                  <ul className="mt-1 ml-6 space-y-0.5 border-l border-[var(--border-subtle)] pl-3">
                    {item.children
                      .filter(
                        (child) =>
                          !child.requiredPermissions ||
                          hasAnyPermission(user, child.requiredPermissions),
                      )
                      .map((child) => (
                        <li key={child.to}>
                          <NavLink
                            to={child.to}
                            end={child.to === '/menu'}
                            onClick={onNavigate}
                            className={({ isActive }) =>
                              cn(
                                'flex min-h-8 items-center rounded-lg px-2.5 py-1 text-xs font-medium transition-colors',
                                isActive
                                  ? 'text-[var(--brand-primary)] font-semibold'
                                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]',
                              )
                            }
                          >
                            {child.label}
                          </NavLink>
                        </li>
                      ))}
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
          'relative hidden shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] transition-[width] duration-200 lg:flex lg:flex-col',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <SidebarContent collapsed={collapsed} />
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className="absolute top-5 -right-3 z-20 flex size-6 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)] shadow-xs hover:text-[var(--ink-primary)]"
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
