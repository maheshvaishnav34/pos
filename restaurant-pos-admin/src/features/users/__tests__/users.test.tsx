import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import type { Business } from '@/types/business.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import type { Role, User } from '@/types/rbac.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { UserDetailPage } from '../pages/UserDetailPage.js';
import { UsersListPage } from '../pages/UsersListPage.js';
import {
  CREATE_USER_DEFAULTS,
  createUserSchema,
  validateScopedRoleAssignments,
} from '../schemas/user.schema.js';

const BIZ_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OUTLET_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OUTLET_2 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const ROLE_PLATFORM = '10000000-0000-4000-8000-000000000001';
const ROLE_BUSINESS = '20000000-0000-4000-8000-000000000002';
const ROLE_OUTLET = '30000000-0000-4000-8000-000000000003';
const USER_TARGET = '44444444-4444-4444-8444-444444444444';

const businessAdmin: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Business Admin',
  email: 'admin@spicegarden.in',
  username: 'admin1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 20,
  roles: [],
  permissions: [
    PERMISSIONS.USERS_MANAGE,
    PERMISSIONS.ROLES_MANAGE,
    PERMISSIONS.BUSINESSES_VIEW,
    PERMISSIONS.OUTLETS_VIEW,
  ],
  businesses: [{ businessId: BIZ_1, isOwner: false, isActive: true }],
  outlets: [
    { outletId: OUTLET_1, businessId: BIZ_1, isActive: true },
    { outletId: OUTLET_2, businessId: BIZ_1, isActive: true },
  ],
};

const outletManager: AuthenticatedUser = {
  ...businessAdmin,
  id: '55555555-5555-4555-8555-555555555555',
  permissions: [PERMISSIONS.USERS_MANAGE, PERMISSIONS.OUTLETS_VIEW],
};

const sampleBusiness: Business = {
  id: BIZ_1,
  businessName: 'Spice Garden Kitchen',
  legalName: null,
  businessCode: 'SPICE_GARDEN',
  businessType: 'RESTAURANT',
  email: null,
  phone: null,
  website: null,
  logo: null,
  address: null,
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: null,
  taxRegistrationNumber: null,
  status: 'ACTIVE',
  isActive: true,
  outletsCount: 2,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const outletOne: Outlet = {
  id: OUTLET_1,
  businessId: BIZ_1,
  outletName: 'Indiranagar Flagship',
  outletCode: 'BLR_IND_01',
  outletType: 'DINE_IN',
  email: null,
  phone: null,
  address: null,
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: null,
  gstin: null,
  openingTime: '09:00',
  closingTime: '23:00',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  isActive: true,
  business: {
    id: BIZ_1,
    businessName: 'Spice Garden Kitchen',
    businessCode: 'SPICE_GARDEN',
    status: 'ACTIVE',
  },
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const outletTwo: Outlet = {
  ...outletOne,
  id: OUTLET_2,
  outletName: 'Koramangala Express',
  outletCode: 'BLR_KRM_02',
};

const roleCatalog: Role[] = [
  {
    id: ROLE_PLATFORM,
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description: null,
    scope: 'PLATFORM',
    hierarchyLevel: 1,
    isSystem: true,
    isActive: true,
    permissions: [],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    id: ROLE_BUSINESS,
    code: 'ACCOUNTANT',
    name: 'Accountant',
    description: null,
    scope: 'BUSINESS',
    hierarchyLevel: 40,
    isSystem: true,
    isActive: true,
    permissions: [],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
  {
    id: ROLE_OUTLET,
    code: 'CASHIER',
    name: 'Cashier',
    description: null,
    scope: 'OUTLET',
    hierarchyLevel: 50,
    isSystem: true,
    isActive: true,
    permissions: [],
    createdAt: '2026-10-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  },
];

const sampleStaff: User = {
  id: USER_TARGET,
  name: 'Meera Cashier',
  email: 'meera@spicegarden.in',
  username: 'meera.pos',
  phone: '+919900112233',
  status: 'ACTIVE',
  lastLoginAt: '2026-11-28T07:00:00.000Z',
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T07:00:00.000Z',
  businesses: [
    {
      businessId: BIZ_1,
      businessName: 'Spice Garden Kitchen',
      businessCode: 'SPICE_GARDEN',
      isOwner: false,
      isActive: true,
    },
  ],
  outlets: [
    {
      outletId: OUTLET_1,
      businessId: BIZ_1,
      outletName: 'Indiranagar Flagship',
      outletCode: 'BLR_IND_01',
      isActive: true,
    },
  ],
  roles: [],
};

let usersDb: User[] = [sampleStaff];
let rolesApiCalls = 0;
let businessesApiCalls = 0;
let lastAssignedRoles: unknown[] = [];
let lastAssignedOutletIds: string[] = [];

const server = setupServer(
  http.get('/api/v1/users', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: usersDb,
        meta: { total: usersDb.length, page: 1, limit: 20, totalPages: 1 },
      },
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/users',
    }),
  ),
  http.post('/api/v1/users', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const created: User = {
      ...sampleStaff,
      id: '77777777-7777-4777-8777-777777777777',
      name: String(body.name),
      email: String(body.email),
      username: String(body.username),
    };
    usersDb = [created, ...usersDb];
    return HttpResponse.json(
      {
        success: true,
        statusCode: 201,
        message: 'created',
        data: created,
        timestamp: '2026-11-28T10:00:00.000Z',
        path: '/api/v1/users',
      },
      { status: 201 },
    );
  }),
  http.get('/api/v1/users/:id', ({ params }) => {
    const found = usersDb.find((u) => u.id === params.id) ?? sampleStaff;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: found,
      timestamp: '2026-11-28T10:00:00.000Z',
      path: `/api/v1/users/${String(params.id)}`,
    });
  }),
  http.put('/api/v1/users/:id/roles', async ({ params, request }) => {
    const body = (await request.json()) as { roleAssignments: unknown[] };
    lastAssignedRoles = body.roleAssignments;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: sampleStaff,
      timestamp: '2026-11-28T10:00:00.000Z',
      path: `/api/v1/users/${String(params.id)}/roles`,
    });
  }),
  http.put('/api/v1/users/:id/outlets', async ({ params, request }) => {
    const body = (await request.json()) as { outletIds: string[] };
    lastAssignedOutletIds = body.outletIds;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: sampleStaff,
      timestamp: '2026-11-28T10:00:00.000Z',
      path: `/api/v1/users/${String(params.id)}/outlets`,
    });
  }),
  http.get('/api/v1/businesses', () => {
    businessesApiCalls += 1;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [sampleBusiness],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      },
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/businesses',
    });
  }),
  http.get('/api/v1/outlets', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [outletOne, outletTwo],
        meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
      },
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/outlets',
    }),
  ),
  http.get('/api/v1/roles', () => {
    rolesApiCalls += 1;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: roleCatalog,
        meta: { total: roleCatalog.length, page: 1, limit: 100, totalPages: 1 },
      },
      timestamp: '2026-11-28T10:00:00.000Z',
      path: '/api/v1/roles',
    });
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
  usersDb = [sampleStaff];
  rolesApiCalls = 0;
  businessesApiCalls = 0;
  lastAssignedRoles = [];
  lastAssignedOutletIds = [];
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
          <Route path="/users" element={<UsersListPage />} />
          <Route path="/users/:id" element={<UserDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('user schemas & scoped role validation', () => {
  it('enforces strong password policy and username regex', () => {
    const weak = createUserSchema.safeParse({
      ...CREATE_USER_DEFAULTS,
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      username: 'ravi.pos',
      password: 'weakpassword',
    });
    expect(weak.success).toBe(false);

    const strong = createUserSchema.safeParse({
      ...CREATE_USER_DEFAULTS,
      name: 'Ravi Kumar',
      email: 'ravi@example.com',
      username: 'ravi.pos',
      password: 'StrongPass@123',
    });
    expect(strong.success).toBe(true);
  });

  it('validates role scope targets for BUSINESS, OUTLET, and PLATFORM roles', () => {
    const roleMap = new Map(roleCatalog.map((r) => [r.id, r]));

    const missingBiz = validateScopedRoleAssignments(
      [{ rowKey: '1', roleId: ROLE_BUSINESS, businessId: '', outletId: '' }],
      roleMap,
    );
    expect(missingBiz.valid).toBe(false);
    expect(missingBiz.errors['1']).toMatch(/requires a Business/i);

    const missingOutlet = validateScopedRoleAssignments(
      [{ rowKey: '2', roleId: ROLE_OUTLET, businessId: BIZ_1, outletId: '' }],
      roleMap,
    );
    expect(missingOutlet.valid).toBe(false);
    expect(missingOutlet.errors['2']).toMatch(/requires an Outlet/i);

    const validSet = validateScopedRoleAssignments(
      [
        { rowKey: '1', roleId: ROLE_BUSINESS, businessId: BIZ_1, outletId: '' },
        { rowKey: '2', roleId: ROLE_OUTLET, businessId: BIZ_1, outletId: OUTLET_1 },
        { rowKey: '3', roleId: ROLE_PLATFORM, businessId: '', outletId: '' },
      ],
      roleMap,
    );
    expect(validSet.valid).toBe(true);
    expect(validSet.payload).toHaveLength(3);
  });
});

describe('Users pages', () => {
  it('skips unauthorized /businesses calls for outlet manager and supports user creation for admin', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: outletManager });
    const { unmount } = renderWithRouter('/users');

    await waitFor(() => {
      expect(screen.getByText('Meera Cashier')).toBeInTheDocument();
    });
    expect(businessesApiCalls).toBe(0);
    unmount();

    useAuthStore.getState().setSession({ accessToken: 'tok', user: businessAdmin });
    renderWithRouter('/users');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add user/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /add user/i }));
    await user.type(screen.getByLabelText(/full name/i), 'Vikram Chef');
    await user.type(screen.getByLabelText(/^username/i), 'vikram.chef');
    await user.type(screen.getByLabelText(/email address/i), 'vikram@spicegarden.in');
    await user.type(screen.getByLabelText(/initial password/i), 'ChefPass@2026');
    await user.click(screen.getByRole('button', { name: 'Create User' }));

    await waitFor(() => {
      expect(screen.getByText('Vikram Chef')).toBeInTheDocument();
    });
    expect(rolesApiCalls).toBeGreaterThan(0);
  });

  it('assigns scoped roles and grouped outlet access on UserDetailPage', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: businessAdmin });
    renderWithRouter(`/users/${USER_TARGET}`);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meera Cashier' })).toBeInTheDocument();
    });

    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Scoped Roles' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add role assignment/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /add role assignment/i }));
    await user.click(screen.getByRole('button', { name: 'Save Role Assignments' }));

    await waitFor(() => {
      expect(lastAssignedRoles).toEqual([{ roleId: ROLE_BUSINESS, businessId: BIZ_1 }]);
    });

    await user.click(screen.getByRole('tab', { name: 'Outlet Access' }));
    await waitFor(() => {
      expect(screen.getByText('Koramangala Express')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(/spice garden kitchen/i));
    await user.click(screen.getByRole('button', { name: 'Save Outlet Access' }));

    await waitFor(() => {
      expect(lastAssignedOutletIds).toEqual([OUTLET_1, OUTLET_2]);
    });
  });
});
