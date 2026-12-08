import { Button } from '@/components/ui/button.js';
import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router';

export function ForbiddenPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-[var(--status-danger-bg)] text-[var(--status-danger)]">
        <ShieldAlert className="size-7" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold text-[var(--ink-primary)]">403 — Access Restricted</h1>
      <p className="mt-2 max-w-md text-sm text-[var(--ink-secondary)]">
        You do not have the required permission or tenant scope to view this page. Contact your
        Business Administrator if access is needed.
      </p>
      <Button asChild className="mt-6">
        <Link to="/profile">Back to My Profile</Link>
      </Button>
    </div>
  );
}
