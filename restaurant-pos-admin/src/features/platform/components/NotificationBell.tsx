import { Button } from '@/components/ui/button.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useNotificationsStore } from '@/stores/notifications.store.js';
import { Bell } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NotificationDropdown } from './NotificationDropdown.js';

export function NotificationBell() {
  const user = useAuthStore((s) => s.user);
  const canView = hasPermission(user, PERMISSIONS.NOTIFICATIONS_VIEW);
  const unreadCount = useNotificationsStore((s) => s.unreadCount);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  if (!canView) return null;

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        className="relative"
      >
        <Bell className="size-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-[var(--brand-primary)] px-1 text-[10px] font-bold leading-4 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </Button>

      {open ? <NotificationDropdown onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
