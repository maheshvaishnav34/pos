import { getDefaultLandingRoute } from '@/features/auth/utils/landing-route.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router';

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);

  if (status === 'bootstrapping') {
    return (
      <div
        role="status"
        aria-label="Checking authentication"
        className="flex items-center justify-center p-10"
      >
        <div className="size-7 animate-spin rounded-full border-3 border-[var(--border-strong)] border-t-[var(--brand-primary)]" />
      </div>
    );
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={getDefaultLandingRoute(user)} replace />;
  }

  return <>{children}</>;
}
