import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import type { Permission, Role } from '@/types/rbac.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PermissionsPage } from '../pages/PermissionsPage.js';
import { RolesPage } from '../pages/RolesPage.js';
import { createPermissionSchema, createRoleSchema } from '../schemas/rbac.schema.js';

const P_DASH = '11111111-1111-4111-8111-111111111111';
const P_MENU_VIEW = '22222222-2222-4222-8222-222222222222';
const P_MENU_MANAGE = '33333333-3333-4333-8333-333333333333';
const ROLE_SYS_SUPER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ROLE_CUSTOM_FLOOR = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const adminActor: AuthenticatedUser = {
  id: '99999999-9999-4999-8999-999999999999',
  name: 'Business Owner',
  email: 'owner@spicegarden.in',
  username: 'owner1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [],
  permissions: [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.USERS_MANAGE],
  businesses: [],
  outlets: [],
};

const permDashboard: Permission = {
  id: P_DASH,
  code: 'dashboard.view',
  name: 'View Dashboard',
  module: 'dashboard',
  description: 'Access owner analytics dashboard',
  isSystem: true,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const permMenuView: Permission = {
  id: P_MENU_VIEW,
  code: 'menu.view',
  name: 'View Menu',
  module: 'menu',
  description: 'Inspect catalog categories and items',
  isSystem: true,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const permMenuManage: Permission = {
  id: P_MENU_MANAGE,
  code: 'menu.manage',
  name: 'Manage Menu',
  module: 'menu',
  description: 'Create and edit menu items',
  isSystem: true,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const superAdminRole: Role = {
  id: ROLE_SYS_SUPER,
  code: 'SUPER_ADMIN',
  name: 'Super Administrator',
  description: 'Platform-wide access',
  scope: 'PLATFORM',
  hierarchyLevel: 1,
  isSystem: true,
  isActive: true,
  permissions: [permDashboard, permMenuView, permMenuManage],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

const floorRole: Role = {
  id: ROLE_CUSTOM_FLOOR,
  code: 'FLOOR_SUPERVISOR',
  name: 'Floor Supervisor',
  description: 'Supervises dining room operations',
  scope: 'OUTLET',
  hierarchyLevel: 35,
  isSystem: false,
  isActive: true,
  permissions: [permDashboard],
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-10-01T00:00:00.000Z',
};

let rolesDb: Role[] = [superAdminRole, floorRole];
let permissionsDb: Permission[] = [permDashboard, permMenuView, permMenuManage];
let lastSavedPermissionsBody: { permissionIds: string[]; mode?: string } | null = null;

const server = setupServer(
  http.get('/api/v1/roles', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: rolesDb,
        meta: { total: rolesDb.length, page: 1, limit: 100, totalPages: 1 },
      },
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/roles',
    }),
  ),
  http.post('/api/v1/roles', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const created: Role = {
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      code: String(body.code),
      name: String(body.name),
      description: (body.description as string | undefined) ?? null,
      scope: (body.scope as Role['scope']) ?? 'OUTLET',
      hierarchyLevel: Number(body.hierarchyLevel ?? 50),
      isSystem: false,
      isActive: true,
      permissions: [],
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
    };
    rolesDb = [...rolesDb, created];
    return HttpResponse.json(
      {
        success: true,
        statusCode: 201,
        message: 'created',
        data: created,
        timestamp: '2026-11-28T10:00:00.000Z',
        path: '/api/v1/roles',
      },
      { status: 201 },
    );
  }),
  http.put('/api/v1/roles/:id/permissions', async ({ params, request }) => {
    const body = (await request.json()) as { permissionIds: string[]; mode?: string };
    lastSavedPermissionsBody = body;
    const assigned = permissionsDb.filter((p) => body.permissionIds.includes(p.id));
    rolesDb = rolesDb.map((r) => (r.id === params.id ? { ...r, permissions: assigned } : r));
    const updated = rolesDb.find((r) => r.id === params.id) ?? floorRole;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: updated,
      timestamp: '2026-11-28T10:00:00.000Z',
      path: `/api/v1/roles/${String(params.id)}/permissions`,
    });
  }),
  http.get('/api/v1/permissions', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: permissionsDb,
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/permissions',
    }),
  ),
  http.post('/api/v1/permissions', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const created: Permission = {
      id: '44444444-4444-4444-8444-444444444444',
      code: String(body.code),
      name: String(body.name),
      module: String(body.module),
      description: (body.description as string | undefined) ?? null,
      isSystem: false,
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
    };
    permissionsDb = [...permissionsDb, created];
    return HttpResponse.json(
      {
        success: true,
        statusCode: 201,
        message: 'created',
        data: created,
        timestamp: '2026-11-28T10:00:00.000Z',
        path: '/api/v1/permissions',
      },
      { status: 201 },
    );
  }),
);

beforeAll(() => {
  server.listen();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  });
});

afterEach(() => {
  server.resetHandlers();
  rolesDb = [superAdminRole, floorRole];
  permissionsDb = [permDashboard, permMenuView, permMenuManage];
  lastSavedPermissionsBody = null;
  useAuthStore.getState().clearSession();
});

afterAll(() => server.close());

function renderWithRouter(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/roles" element={<RolesPage />} />
          <Route path="/permissions" element={<PermissionsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('RBAC schemas', () => {
  it('validates custom role code, hierarchy bounds, and permission snake_case code', () => {
    expect(
      createRoleSchema.safeParse({
        code: 'FLOOR_CAPTAIN',
        name: 'Floor Captain',
        description: '',
        scope: 'OUTLET',
        hierarchyLevel: 45,
      }).success,
    ).toBe(true);

    expect(
      createRoleSchema.safeParse({
        code: '1BAD',
        name: 'Bad',
        description: '',
        scope: 'OUTLET',
        hierarchyLevel: 1,
      }).success,
    ).toBe(false);

    expect(
      createPermissionSchema.safeParse({
        code: 'reports.export',
        name: 'Export Reports',
        module: 'reports',
        description: '',
      }).success,
    ).toBe(true);

    expect(
      createPermissionSchema.safeParse({
        code: 'invalidcode',
        name: 'Invalid',
        module: 'reports',
        description: '',
      }).success,
    ).toBe(false);
  });
});

describe('RolesPage & PermissionsPage', () => {
  it('protects system role deletion and supports module select-all permission matrix updates', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: adminActor });
    renderWithRouter('/roles');

    await waitFor(() => {
      expect(screen.getByText(/permission matrix — floor supervisor/i)).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Delete role Super Administrator' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete role Floor Supervisor' })).toBeEnabled();

    const user = userEvent.setup();

    await user.click(screen.getByLabelText(/^menu$/i));

    await waitFor(() => {
      expect(
        screen.getByText(/pending diff \(replace\): \+2 added, -0 removed/i),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Save Permissions' }));

    await waitFor(() => {
      expect(lastSavedPermissionsBody).toEqual({
        permissionIds: [P_DASH, P_MENU_VIEW, P_MENU_MANAGE],
        mode: 'replace',
      });
    });

    await user.click(screen.getByRole('button', { name: /create custom role/i }));
    await user.type(screen.getByLabelText(/role code/i), 'SHIFT_LEAD');
    await user.type(screen.getByLabelText(/role name/i), 'Shift Lead');
    await user.click(screen.getByRole('button', { name: 'Create Role' }));

    await waitFor(() => {
      expect(screen.getByText('Shift Lead')).toBeInTheDocument();
    });
  });

  it('lists permissions on PermissionsPage and allows creating a custom permission', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: adminActor });
    renderWithRouter('/permissions');

    await waitFor(() => {
      expect(screen.getByText('dashboard.view')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /add permission/i }));
    await user.type(screen.getByLabelText(/permission code/i), 'reports.export');
    await user.type(screen.getByLabelText(/display name/i), 'Export Reports');
    await user.type(screen.getByLabelText(/^module/i), 'reports');
    await user.click(screen.getByRole('button', { name: 'Create Permission' }));

    await waitFor(() => {
      expect(screen.getByText('reports.export')).toBeInTheDocument();
    });
  });
});
