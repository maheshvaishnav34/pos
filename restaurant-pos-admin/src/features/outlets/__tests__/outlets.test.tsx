import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import type { Business } from '@/types/business.types.js';
import type { Outlet, OutletSettings } from '@/types/outlet.types.js';
import type { User } from '@/types/rbac.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { OutletDetailPage } from '../pages/OutletDetailPage.js';
import { OutletsListPage } from '../pages/OutletsListPage.js';
import {
  buildOutletFormSchema,
  OUTLET_FORM_DEFAULTS,
  outletSettingsSchema,
  toCreateOutletPayload,
  toUpdateOutletPayload,
} from '../schemas/outlet.schema.js';

const BIZ_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OUTLET_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const OUTLET_2 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const USER_2 = '22222222-2222-4222-8222-222222222222';

const businessAdmin: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Regional Admin',
  email: 'admin@spicegarden.in',
  username: 'admin1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 85,
  roles: [],
  permissions: [
    PERMISSIONS.BUSINESSES_VIEW,
    PERMISSIONS.OUTLETS_VIEW,
    PERMISSIONS.OUTLETS_MANAGE,
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.USERS_MANAGE,
  ],
  businesses: [{ businessId: BIZ_ID, isOwner: true, isActive: true }],
  outlets: [{ outletId: OUTLET_1, businessId: BIZ_ID, isActive: true }],
};

const outletManagerReadOnly: AuthenticatedUser = {
  ...businessAdmin,
  id: '44444444-4444-4444-8444-444444444444',
  permissions: [PERMISSIONS.OUTLETS_VIEW],
};

const sampleBusiness: Business = {
  id: BIZ_ID,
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
  businessId: BIZ_ID,
  outletName: 'Indiranagar Flagship',
  outletCode: 'BLR_IND_01',
  outletType: 'DINE_IN',
  email: 'ind@spicegarden.in',
  phone: '+91 8041234567',
  address: '100 Feet Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: '560038',
  gstin: '29AABCS1429B1ZS',
  openingTime: '09:00',
  closingTime: '23:00',
  timezone: 'Asia/Kolkata',
  status: 'ACTIVE',
  isActive: true,
  business: {
    id: BIZ_ID,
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
  outletName: 'Koramangala Cloud',
  outletCode: 'BLR_KRM_02',
  outletType: 'CLOUD_KITCHEN',
};

const sampleOutletSettings: OutletSettings = {
  id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  outletId: OUTLET_1,
  contactEmail: 'ind@spicegarden.in',
  contactPhone: '+91 8041234567',
  address: '100 Feet Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: '560038',
  openingTime: '09:00',
  closingTime: '23:00',
  timezone: 'Asia/Kolkata',
  gstin: '29AABCS1429B1ZS',
  receiptFooter: 'Thanks for dining with us!',
  operationalStatus: 'OPEN',
  preferences: { autoPrintKot: true },
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const sampleStaffUser: User = {
  id: USER_2,
  name: 'Kiran Cashier',
  email: 'kiran@spicegarden.in',
  username: 'kiran_pos',
  phone: null,
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
  businesses: [],
  outlets: [],
  roles: [],
};

let outletStore: Outlet[] = [outletOne, outletTwo];
let outletUsersStore: User[] = [];
let businessesEndpointCalled = 0;
let lastMultiOutletIds: string[] = [];
let lastSettingsBody: Record<string, unknown> | null = null;

const server = setupServer(
  http.get('/api/v1/businesses', () => {
    businessesEndpointCalled += 1;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [sampleBusiness],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: '/api/v1/businesses',
    });
  }),
  http.get('/api/v1/outlets', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: outletStore,
        meta: { total: outletStore.length, page: 1, limit: 20, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: '/api/v1/outlets',
    }),
  ),
  http.get('/api/v1/businesses/:businessId/outlets', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: outletStore,
        meta: { total: outletStore.length, page: 1, limit: 100, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${BIZ_ID}/outlets`,
    }),
  ),
  http.post('/api/v1/businesses/:businessId/outlets', async ({ params, request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const created: Outlet = {
      ...outletOne,
      id: '99999999-9999-4999-8999-999999999999',
      businessId: String(params.businessId),
      outletName: String(body.outletName),
      outletCode: String(body.outletCode),
    };
    outletStore = [created, ...outletStore];
    return HttpResponse.json(
      {
        success: true,
        statusCode: 201,
        message: 'created',
        data: created,
        timestamp: '2026-11-28T09:00:00.000Z',
        path: `/api/v1/businesses/${String(params.businessId)}/outlets`,
      },
      { status: 201 },
    );
  }),
  http.get('/api/v1/outlets/:id', ({ params }) => {
    const found = outletStore.find((o) => o.id === params.id) ?? outletOne;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: found,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${String(params.id)}`,
    });
  }),
  http.patch('/api/v1/outlets/:id/status', async ({ params, request }) => {
    const body = (await request.json()) as { status: Outlet['status'] };
    outletStore = outletStore.map((o) =>
      o.id === params.id ? { ...o, status: body.status, isActive: body.status === 'ACTIVE' } : o,
    );
    const updated = outletStore.find((o) => o.id === params.id) ?? outletOne;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: updated,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${String(params.id)}/status`,
    });
  }),
  http.get('/api/v1/outlets/:outletId/settings', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: sampleOutletSettings,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${OUTLET_1}/settings`,
    }),
  ),
  http.patch('/api/v1/outlets/:outletId/settings', async ({ request }) => {
    lastSettingsBody = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: {
        ...sampleOutletSettings,
        ...lastSettingsBody,
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${OUTLET_1}/settings`,
    });
  }),
  http.get('/api/v1/outlets/:outletId/users', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: outletUsersStore,
        meta: { total: outletUsersStore.length, page: 1, limit: 20, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${OUTLET_1}/users`,
    }),
  ),
  http.get('/api/v1/users', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [sampleStaffUser],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: '/api/v1/users',
    }),
  ),
  http.post('/api/v1/outlets/:outletId/users/:userId', ({ params }) => {
    outletUsersStore = [{ ...sampleStaffUser, id: String(params.userId) }];
    return HttpResponse.json({
      success: true,
      statusCode: 201,
      message: 'assigned',
      data: {
        id: 'assign-out-1',
        outletId: String(params.outletId),
        userId: String(params.userId),
        isActive: true,
        createdAt: '2026-11-28T09:00:00.000Z',
        updatedAt: '2026-11-28T09:00:00.000Z',
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/outlets/${String(params.outletId)}/users/${String(params.userId)}`,
    });
  }),
  http.get('/api/v1/users/:userId/outlets', ({ params }) =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        userId: String(params.userId),
        outlets: [
          {
            outletId: OUTLET_1,
            businessId: BIZ_ID,
            outletName: outletOne.outletName,
            outletCode: outletOne.outletCode,
            status: 'ACTIVE',
            assignmentActive: true,
            city: 'Bengaluru',
          },
        ],
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/users/${String(params.userId)}/outlets`,
    }),
  ),
  http.post('/api/v1/users/:userId/outlets', async ({ params, request }) => {
    const body = (await request.json()) as { outletIds: string[] };
    lastMultiOutletIds = body.outletIds;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'synced',
      data: {
        userId: String(params.userId),
        outlets: [],
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/users/${String(params.userId)}/outlets`,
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
  outletStore = [outletOne, outletTwo];
  outletUsersStore = [];
  businessesEndpointCalled = 0;
  lastMultiOutletIds = [];
  lastSettingsBody = null;
  useAuthStore.getState().clearSession();
});

afterAll(() => server.close());

function renderWithQuery(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/outlets" element={<OutletsListPage />} />
          <Route path="/outlets/:id" element={<OutletDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('outlet schemas', () => {
  it('validates businessId on create, HH:MM times, GSTIN, and operational settings', () => {
    const createSchema = buildOutletFormSchema(false);
    const missingBiz = createSchema.safeParse({
      ...OUTLET_FORM_DEFAULTS,
      outletName: 'Jayanagar',
      outletCode: 'BLR_JAY_01',
    });
    expect(missingBiz.success).toBe(false);

    const badTime = createSchema.safeParse({
      ...OUTLET_FORM_DEFAULTS,
      businessId: BIZ_ID,
      outletName: 'Jayanagar',
      outletCode: 'BLR_JAY_01',
      openingTime: '25:00',
      gstin: 'BAD',
    });
    expect(badTime.success).toBe(false);

    const valid = createSchema.safeParse({
      ...OUTLET_FORM_DEFAULTS,
      businessId: BIZ_ID,
      outletName: 'Jayanagar Branch',
      outletCode: 'BLR_JAY_01',
      openingTime: '08:30',
      closingTime: '22:45',
      gstin: '29aabcs1429b1zs',
      email: '',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(toCreateOutletPayload(valid.data).gstin).toBe('29AABCS1429B1ZS');
      expect(toCreateOutletPayload(valid.data).email).toBeUndefined();
      expect(toUpdateOutletPayload(valid.data).email).toBeNull();
    }

    const badFooter = outletSettingsSchema.safeParse({
      operationalStatus: 'PAUSED',
      openingTime: '09:00',
      closingTime: '23:00',
      timezone: 'Asia/Kolkata',
      gstin: '',
      receiptFooter: 'a'.repeat(501),
      contactEmail: '',
      contactPhone: '',
      address: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      preferencesJson: '',
    });
    expect(badFooter.success).toBe(false);
  });
});

describe('Outlets pages', () => {
  it('avoids unauthorized /businesses calls for outlet-scoped viewer and supports create flow when authorized', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: outletManagerReadOnly });
    const { unmount } = renderWithQuery('/outlets');

    await waitFor(() => {
      expect(screen.getByText('Indiranagar Flagship')).toBeInTheDocument();
    });
    expect(businessesEndpointCalled).toBe(0);
    expect(screen.queryByRole('button', { name: /add outlet/i })).not.toBeInTheDocument();
    unmount();

    useAuthStore.getState().setSession({ accessToken: 'tok', user: businessAdmin });
    renderWithQuery('/outlets');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add outlet/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /add outlet/i }));
    await user.type(screen.getByLabelText(/outlet name/i), 'Whitefield Diner');
    await user.type(screen.getByLabelText(/outlet code/i), 'BLR_WFD_03');
    await user.click(screen.getByRole('button', { name: 'Create Outlet' }));

    await waitFor(() => {
      expect(screen.getByText('Whitefield Diner')).toBeInTheDocument();
    });
  });

  it('updates outlet settings and syncs multi-outlet access in OutletDetailPage', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: businessAdmin });
    renderWithQuery(`/outlets/${OUTLET_1}`);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Indiranagar Flagship' })).toBeInTheDocument();
    });

    const user = userEvent.setup();

    await user.click(screen.getByRole('tab', { name: 'Settings & Hours' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/receipt footer/i)).toHaveValue('Thanks for dining with us!');
    });
    await user.clear(screen.getByLabelText(/receipt footer/i));
    await user.type(screen.getByLabelText(/receipt footer/i), 'Order again online!');
    await user.click(screen.getByRole('button', { name: 'Save Outlet Settings' }));

    await waitFor(() => {
      expect(lastSettingsBody?.receiptFooter).toBe('Order again online!');
    });

    await user.click(screen.getByRole('tab', { name: 'Assigned Users' }));
    await user.type(screen.getByLabelText(/or user uuid/i), USER_2);
    await user.click(screen.getByRole('button', { name: 'Assign User' }));

    await waitFor(() => {
      expect(screen.getByText('Kiran Cashier')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /multi-outlet access/i }));
    await waitFor(() => {
      expect(screen.getByText('Koramangala Cloud')).toBeInTheDocument();
    });
    await user.click(screen.getByLabelText(/koramangala cloud/i));
    await user.click(screen.getByRole('button', { name: /assign 2 outlet/i }));

    await waitFor(() => {
      expect(lastMultiOutletIds).toEqual([OUTLET_1, OUTLET_2]);
    });
  });
});
