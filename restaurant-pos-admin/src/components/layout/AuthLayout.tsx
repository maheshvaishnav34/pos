import { ChefHat } from 'lucide-react';
import { Outlet } from 'react-router';

export function AuthLayout() {
  return (
    <div className="grid min-h-screen bg-[var(--surface-canvas)] lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-[#d92b3a] to-[#8f1420] p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-xs">
            <ChefHat className="size-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-lg font-bold tracking-tight">Restaurant POS Admin</p>
            <p className="text-xs text-white/80">Multi-Outlet Back-Office Command Center</p>
          </div>
        </div>

        <div className="max-w-md space-y-4">
          <h1 className="text-3xl leading-tight font-bold">
            Centralized restaurant operations, menus, and role security in one place.
          </h1>
          <p className="text-sm text-white/85">
            Manage businesses, multi-branch outlets, dynamic RBAC permissions, head-office menu
            publishing, and outlet analytics with full tenant isolation.
          </p>
        </div>

        <p className="text-xs text-white/70">
          Connected to NestJS REST API (/api/v1) with JWT + HttpOnly Refresh Rotation.
        </p>
      </div>

      <main className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
