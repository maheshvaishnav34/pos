import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Badge } from '@/components/ui/badge.js';
import { Button } from '@/components/ui/button.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, KeyRound, LogOut, ShieldCheck, Store, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { authApi } from '../api/auth.api.js';
import { ChangePasswordForm } from '../components/ChangePasswordForm.js';

export function ProfileSecurityPage() {
  const user = useAuthStore((s) => s.user);
  const clearSession = useAuthStore((s) => s.clearSession);
  const resetTenant = useTenantStore((s) => s.reset);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  if (!user) return null;

  const handleLogout = async (allSessions: boolean) => {
    setIsLoggingOut(true);
    try {
      await authApi.logout(allSessions);
    } catch {
      // Clear local session regardless of server response
    } finally {
      clearSession();
      resetTenant();
      queryClient.clear();
      setIsLoggingOut(false);
      setLogoutAllOpen(false);
      toast.success(allSessions ? 'All active sessions revoked' : 'Signed out successfully');
      navigate('/login', { replace: true });
    }
  };

  return (
    <section aria-labelledby="main-content" className="space-y-6">
      <PageHeader
        title="Profile & Security"
        description="Inspect your active RBAC roles, authorized business/outlet scope, and account security."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => void handleLogout(false)}
              disabled={isLoggingOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign Out This Device
            </Button>
            <Button
              variant="destructive"
              onClick={() => setLogoutAllOpen(true)}
              disabled={isLoggingOut}
            >
              <LogOut className="size-4" aria-hidden="true" />
              Revoke All Sessions
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="size-4.5 text-[var(--brand-primary)]" aria-hidden="true" />
              Account Identity
            </CardTitle>
            <CardDescription>Verified user metadata from /api/v1/auth/me</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Full Name</dt>
                <dd className="mt-0.5 font-semibold">{user.name}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Status</dt>
                <dd className="mt-0.5">
                  <StatusBadge status={user.status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Email</dt>
                <dd className="mt-0.5 break-all">{user.email}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Username</dt>
                <dd className="mt-0.5 font-mono text-xs">{user.username}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Phone</dt>
                <dd className="mt-0.5">{user.phone ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[var(--ink-muted)]">Platform Privilege</dt>
                <dd className="mt-0.5">
                  {user.isSuperAdmin ? (
                    <Badge variant="default">SUPER_ADMIN (Unrestricted)</Badge>
                  ) : (
                    <Badge variant="secondary">
                      Scoped Hierarchy L{user.highestHierarchyLevel}
                    </Badge>
                  )}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-4.5 text-[var(--brand-primary)]" aria-hidden="true" />
              Change Password
            </CardTitle>
            <CardDescription>
              Update your password. For security, changing password revokes all active tokens.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4.5 text-[var(--brand-primary)]" aria-hidden="true" />
              Assigned Roles ({user.roles.length})
            </CardTitle>
            <CardDescription>Scoped roles granted to your account</CardDescription>
          </CardHeader>
          <CardContent>
            {user.roles.length === 0 ? (
              <p className="text-sm text-[var(--ink-muted)]">No scoped roles assigned.</p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {user.roles.map((role) => (
                  <li
                    key={`${role.id}:${role.businessId ?? 'global'}:${role.outletId ?? 'all'}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-3.5 py-2.5"
                  >
                    <div>
                      <p className="font-semibold text-[var(--ink-primary)]">{role.name}</p>
                      <p className="font-mono text-xs text-[var(--ink-muted)]">{role.code}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="info">{role.scope}</Badge>
                      {role.businessId ? (
                        <Badge variant="outline">Biz {role.businessId.slice(0, 8)}</Badge>
                      ) : null}
                      {role.outletId ? (
                        <Badge variant="outline">Outlet {role.outletId.slice(0, 8)}</Badge>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-4.5 text-[var(--brand-primary)]" aria-hidden="true" />
              Authorized Tenant Scope
            </CardTitle>
            <CardDescription>
              Businesses ({user.businesses.length}) & Outlets ({user.outlets.length})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                <Building2 className="size-3.5" aria-hidden="true" />
                Businesses
              </h3>
              {user.businesses.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  {user.isSuperAdmin
                    ? 'Platform Super Admin has cross-business access.'
                    : 'No explicit business memberships.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {user.businesses.map((biz) => (
                    <Badge key={biz.businessId} variant={biz.isActive ? 'success' : 'secondary'}>
                      {biz.businessId.slice(0, 8)} {biz.isOwner ? '(Owner)' : ''}
                    </Badge>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--ink-muted)] uppercase">
                <Store className="size-3.5" aria-hidden="true" />
                Outlets
              </h3>
              {user.outlets.length === 0 ? (
                <p className="text-xs text-[var(--ink-muted)]">
                  {user.isSuperAdmin
                    ? 'Platform Super Admin has cross-outlet access.'
                    : 'No outlet-specific assignments.'}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {user.outlets.map((outlet) => (
                    <Badge
                      key={outlet.outletId}
                      variant={outlet.isActive ? 'success' : 'secondary'}
                    >
                      {outlet.outletId.slice(0, 8)}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Effective Permissions ({user.permissions.length})</CardTitle>
          <CardDescription>
            Granular capabilities evaluated by RBAC route and UI guards
          </CardDescription>
        </CardHeader>
        <CardContent>
          {user.isSuperAdmin ? (
            <p className="text-sm text-[var(--ink-secondary)]">
              Full platform permissions enabled via <code>isSuperAdmin</code>.
            </p>
          ) : user.permissions.length === 0 ? (
            <p className="text-sm text-[var(--ink-muted)]">No permissions assigned.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {user.permissions.map((perm) => (
                <Badge key={perm} variant="secondary" className="font-mono text-xs">
                  {perm}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={logoutAllOpen}
        onOpenChange={setLogoutAllOpen}
        title="Revoke All Active Sessions?"
        description="This will sign you out across all browsers, terminals, and devices immediately."
        variant="destructive"
        confirmLabel="Sign Out Everywhere"
        isLoading={isLoggingOut}
        onConfirm={() => handleLogout(true)}
      />
    </section>
  );
}
