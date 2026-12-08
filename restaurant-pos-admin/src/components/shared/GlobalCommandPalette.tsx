import { ADMIN_NAVIGATION } from '@/app/navigation.js';
import { Input } from '@/components/ui/input.js';
import { hasAnyPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { ArrowRight, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useHotkeys } from 'react-hotkeys-hook';
import { useNavigate } from 'react-router';

interface PaletteRoute {
  label: string;
  group: string;
  to: string;
}

export function GlobalCommandPalette() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useHotkeys(
    'ctrl+k, meta+k',
    (e) => {
      e.preventDefault();
      setOpen((prev) => !prev);
    },
    { enableOnFormTags: true },
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setQuery('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const routes: PaletteRoute[] = useMemo(() => {
    const list: PaletteRoute[] = [];
    for (const item of ADMIN_NAVIGATION) {
      if (item.requiredPermissions && !hasAnyPermission(user, item.requiredPermissions)) {
        continue;
      }
      if (item.children && item.children.length > 0) {
        for (const child of item.children) {
          if (child.requiredPermissions && !hasAnyPermission(user, child.requiredPermissions)) {
            continue;
          }
          list.push({ label: child.label, group: item.label, to: child.to });
        }
      } else {
        list.push({ label: item.label, group: 'Workspace', to: item.to });
      }
    }
    return list;
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return routes.slice(0, 12);
    return routes
      .filter((r) => r.label.toLowerCase().includes(q) || r.group.toLowerCase().includes(q))
      .slice(0, 12);
  }, [routes, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden h-9 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-3 text-xs text-[var(--ink-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] xl:inline-flex"
      >
        <Search className="size-3.5" aria-hidden="true" />
        <span>Quick Jump...</span>
        <kbd className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 font-mono text-[10px] shadow-2xs">
          Ctrl+K
        </kbd>
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Quick command navigation"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === dialogRef.current) setOpen(false);
        }}
        className="m-auto w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-0 text-[var(--ink-primary)] shadow-2xl backdrop:bg-slate-950/50"
      >
        <div className="border-b border-[var(--border-subtle)] p-3">
          <div className="flex items-center gap-2">
            <Search className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Jump to POS, Kitchen KDS, Menu Studio, Day-End..."
              className="border-0 shadow-none focus-visible:ring-0"
            />
          </div>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
              No matching screens found.
            </p>
          ) : (
            filtered.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate(item.to);
                }}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-[var(--brand-primary-soft)]"
              >
                <div>
                  <p className="font-semibold text-[var(--ink-primary)]">{item.label}</p>
                  <p className="text-xs text-[var(--ink-muted)]">{item.group}</p>
                </div>
                <ArrowRight className="size-4 text-[var(--ink-muted)]" aria-hidden="true" />
              </button>
            ))
          )}
        </div>
      </dialog>
    </>
  );
}
