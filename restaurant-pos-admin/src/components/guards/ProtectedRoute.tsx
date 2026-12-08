import { useAuthStore } from '@/stores/auth.store.js';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const location = useLocation();

  if (status === 'bootstrapping') {
    return (
      <div
        role="status"
        aria-label="Restoring session"
        className="flex min-h-screen items-center justify-center bg-[var(--surface-canvas)]"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="size-8 animate-spin rounded-full border-3 border-[var(--border-strong)] border-t-[var(--brand-primary)]" />
          <p className="text-sm font-medium text-[var(--ink-secondary)]">
            Verifying your session...
          </p>
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
