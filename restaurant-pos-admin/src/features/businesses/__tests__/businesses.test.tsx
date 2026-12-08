import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import type { Business, BusinessSettings } from '@/types/business.types.js';
import type { Outlet } from '@/types/outlet.types.js';
import type { User } from '@/types/rbac.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BusinessDetailPage } from '../pages/BusinessDetailPage.js';
import { BusinessesListPage } from '../pages/BusinessesListPage.js';
import {
  BUSINESS_FORM_DEFAULTS,
  businessFormSchema,
  businessSettingsSchema,
  toCreateBusinessPayload,
  toUpdateBusinessPayload,
} from '../schemas/business.schema.js';

const BIZ_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const USER_ID_2 = '22222222-2222-4222-8222-222222222222';

const adminUser: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Chain Owner',
  email: 'owner@spicegarden.in',
  username: 'owner1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 90,
  roles: [],
  permissions: [
    PERMISSIONS.BUSINESSES_VIEW,
    PERMISSIONS.BUSINESSES_MANAGE,
    PERMISSIONS.OUTLETS_VIEW,
    PERMISSIONS.OUTLETS_MANAGE,
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.USERS_MANAGE,
  ],
  businesses: [{ businessId: BIZ_ID, isOwner: true, isActive: true }],
  outlets: [],
};

const readOnlyViewer: AuthenticatedUser = {
  ...adminUser,
  id: '33333333-3333-4333-8333-333333333333',
  permissions: [PERMISSIONS.BUSINESSES_VIEW, PERMISSIONS.OUTLETS_VIEW],
};

const sampleBusiness: Business = {
  id: BIZ_ID,
  businessName: 'Spice Garden Kitchen',
  legalName: 'Spice Garden Hospitality Pvt Ltd',
  businessCode: 'SPICE_GARDEN',
  businessType: 'RESTAURANT',
  email: 'ops@spicegarden.in',
  phone: '+91 9876543210',
  website: 'https://spicegarden.in',
  logo: null,
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: '560038',
  taxRegistrationNumber: '29AABCS1429B1ZS',
  status: 'ACTIVE',
  isActive: true,
  outletsCount: 1,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const sampleSettings: BusinessSettings = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  businessId: BIZ_ID,
  displayName: 'Spice Garden',
  logo: null,
  contactEmail: 'billing@spicegarden.in',
  contactPhone: '+91 9876543210',
  website: 'https://spicegarden.in',
  registeredAddress: '100 Feet Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  country: 'India',
  postalCode: '560038',
  defaultCurrency: 'INR',
  timezone: 'Asia/Kolkata',
  taxRegistrationNumber: '29AABCS1429B1ZS',
  taxRegistrationLabel: 'GSTIN',
  preferences: { fiscalYearStartMonth: 4 },
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const sampleOutlet: Outlet = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  businessId: BIZ_ID,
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
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
};

const candidateSystemUser: User = {
  id: USER_ID_2,
  name: 'Aarav Ops Manager',
  email: 'aarav@spicegarden.in',
  username: 'aarav_ops',
  phone: null,
  status: 'ACTIVE',
  lastLoginAt: null,
  createdAt: '2026-10-01T00:00:00.000Z',
  updatedAt: '2026-11-28T06:00:00.000Z',
  businesses: [],
  outlets: [],
  roles: [],
};

let businessStore: Business[] = [sampleBusiness];
let assignedUsersStore: User[] = [];
let lastSettingsPatch: Record<string, unknown> | null = null;
let lastStatusPatch: string | null = null;

const server = setupServer(
  http.get('/api/v1/businesses', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: businessStore,
        meta: { total: businessStore.length, page: 1, limit: 20, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: '/api/v1/businesses',
    }),
  ),
  http.post('/api/v1/businesses', async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const created: Business = {
      ...sampleBusiness,
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      businessName: String(body.businessName),
      businessCode: String(body.businessCode),
      city: (body.city as string | undefined) ?? null,
    };
    businessStore = [created, ...businessStore];
    return HttpResponse.json(
      {
        success: true,
        statusCode: 201,
        message: 'created',
        data: created,
        timestamp: '2026-11-28T09:00:00.000Z',
        path: '/api/v1/businesses',
      },
      { status: 201 },
    );
  }),
  http.get('/api/v1/businesses/:id', ({ params }) => {
    const found = businessStore.find((b) => b.id === params.id) ?? sampleBusiness;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: found,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${String(params.id)}`,
    });
  }),
  http.patch('/api/v1/businesses/:id/status', async ({ params, request }) => {
    const body = (await request.json()) as { status: Business['status'] };
    lastStatusPatch = body.status;
    businessStore = businessStore.map((b) =>
      b.id === params.id ? { ...b, status: body.status, isActive: body.status === 'ACTIVE' } : b,
    );
    const updated = businessStore.find((b) => b.id === params.id) ?? sampleBusiness;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: updated,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${String(params.id)}/status`,
    });
  }),
  http.get('/api/v1/businesses/:businessId/outlets', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [sampleOutlet],
        meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${BIZ_ID}/outlets`,
    }),
  ),
  http.get('/api/v1/businesses/:businessId/settings', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: sampleSettings,
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${BIZ_ID}/settings`,
    }),
  ),
  http.patch('/api/v1/businesses/:businessId/settings', async ({ request }) => {
    lastSettingsPatch = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'updated',
      data: {
        ...sampleSettings,
        ...lastSettingsPatch,
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${BIZ_ID}/settings`,
    });
  }),
  http.get('/api/v1/businesses/:businessId/users', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: assignedUsersStore,
        meta: { total: assignedUsersStore.length, page: 1, limit: 20, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${BIZ_ID}/users`,
    }),
  ),
  http.get('/api/v1/users', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        items: [candidateSystemUser],
        meta: { total: 1, page: 1, limit: 25, totalPages: 1 },
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: '/api/v1/users',
    }),
  ),
  http.post('/api/v1/businesses/:businessId/users/:userId', ({ params }) => {
    assignedUsersStore = [
      {
        ...candidateSystemUser,
        id: String(params.userId),
        businesses: [
          {
            businessId: String(params.businessId),
            businessName: sampleBusiness.businessName,
            businessCode: sampleBusiness.businessCode,
            isOwner: false,
            isActive: true,
          },
        ],
      },
    ];
    return HttpResponse.json({
      success: true,
      statusCode: 201,
      message: 'assigned',
      data: {
        id: 'assign-1',
        businessId: String(params.businessId),
        userId: String(params.userId),
        isOwner: false,
        isActive: true,
        createdAt: '2026-11-28T09:00:00.000Z',
        updatedAt: '2026-11-28T09:00:00.000Z',
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${String(params.businessId)}/users/${String(params.userId)}`,
    });
  }),
  http.delete('/api/v1/businesses/:businessId/users/:userId', ({ params }) => {
    assignedUsersStore = [];
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'removed',
      data: {
        removed: true,
        businessId: String(params.businessId),
        userId: String(params.userId),
      },
      timestamp: '2026-11-28T09:00:00.000Z',
      path: `/api/v1/businesses/${String(params.businessId)}/users/${String(params.userId)}`,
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
  businessStore = [sampleBusiness];
  assignedUsersStore = [];
  lastSettingsPatch = null;
  lastStatusPatch = null;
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
          <Route path="/businesses" element={<BusinessesListPage />} />
          <Route path="/businesses/:id" element={<BusinessDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('business schemas', () => {
  it('validates business codes, Unicode names, URLs, currency, timezone, and payload clearing', () => {
    const badCode = businessFormSchema.safeParse({
      ...BUSINESS_FORM_DEFAULTS,
      businessName: 'Café Saffron • दिल्ली',
      businessCode: 'bad code!',
      website: 'ftp://invalid.com',
    });
    expect(badCode.success).toBe(false);

    const good = businessFormSchema.safeParse({
      ...BUSINESS_FORM_DEFAULTS,
      businessName: 'Café Saffron • दिल्ली',
      businessCode: 'CAFE_DELHI_01',
      website: 'https://cafesaffron.in',
      email: 'ops@cafesaffron.in',
      legalName: '',
    });
    expect(good.success).toBe(true);
    if (good.success) {
      expect(toCreateBusinessPayload(good.data).legalName).toBeUndefined();
      expect(toUpdateBusinessPayload(good.data).legalName).toBeNull();
    }

    const badSettings = businessSettingsSchema.safeParse({
      displayName: '',
      logo: '',
      contactEmail: '',
      contactPhone: '',
      website: '',
      registeredAddress: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      defaultCurrency: 'IN',
      timezone: 'Invalid/Zone',
      taxRegistrationNumber: '',
      taxRegistrationLabel: '',
      preferencesJson: '["not-an-object"]',
    });
    expect(badSettings.success).toBe(false);
  });
});

describe('Businesses pages', () => {
  it('allows authorized user to list and create a business, and hides Add Business without permission', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: readOnlyViewer });
    const { unmount } = renderWithQuery('/businesses');

    await waitFor(() => {
      expect(screen.getByText('Spice Garden Kitchen')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /add business/i })).not.toBeInTheDocument();
    unmount();

    useAuthStore.getState().setSession({ accessToken: 'tok', user: adminUser });
    renderWithQuery('/businesses');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /add business/i })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /add business/i }));

    expect(screen.getByRole('heading', { level: 1, name: 'Create Business' })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/business name/i), 'Dakshin Bistro');
    await user.type(screen.getByLabelText(/business code/i), 'DAKSHIN_01');
    await user.type(screen.getByLabelText(/^city$/i), 'Chennai');
    await user.click(screen.getByRole('button', { name: 'Create Business' }));

    await waitFor(() => {
      expect(screen.getByText('Dakshin Bistro')).toBeInTheDocument();
    });
  });

  it('supports BusinessDetailPage status transition, settings update, and user assignment', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: adminUser });
    renderWithQuery(`/businesses/${BIZ_ID}`);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Spice Garden Kitchen' })).toBeInTheDocument();
    });
    expect(screen.getByText('Indiranagar Flagship')).toBeInTheDocument();

    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: /suspend business/i }));
    await user.click(
      screen
        .getAllByRole('button', { name: 'Suspend Business' })
        .find((el) => el.closest('dialog'))!,
    );
    await waitFor(() => {
      expect(lastStatusPatch).toBe('SUSPENDED');
    });

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    await waitFor(() => {
      expect(screen.getByLabelText(/tax label/i)).toHaveValue('GSTIN');
    });
    await user.clear(screen.getByLabelText(/tax label/i));
    await user.type(screen.getByLabelText(/tax label/i), 'VAT');
    await user.click(screen.getByRole('button', { name: 'Save Business Settings' }));

    await waitFor(() => {
      expect(lastSettingsPatch?.taxRegistrationLabel).toBe('VAT');
    });

    await user.click(screen.getByRole('tab', { name: 'Assigned Users' }));
    await user.type(screen.getByLabelText(/or user uuid/i), USER_ID_2);
    await user.click(screen.getByRole('button', { name: 'Assign User' }));

    await waitFor(() => {
      expect(screen.getByText('Aarav Ops Manager')).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('button', { name: /remove aarav ops manager from business/i }),
    );
    await user.click(screen.getByRole('button', { name: 'Remove User' }));

    await waitFor(() => {
      expect(screen.queryByText('Aarav Ops Manager')).not.toBeInTheDocument();
    });
  });

  it('shows read-only settings lock banner when settings.manage is missing', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: readOnlyViewer });
    renderWithQuery(`/businesses/${BIZ_ID}`);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Spice Garden Kitchen' })).toBeInTheDocument();
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Settings' }));

    await waitFor(() => {
      expect(screen.getByText(/view-only access/i)).toBeInTheDocument();
    });
    expect(
      screen.queryByRole('button', { name: 'Save Business Settings' }),
    ).not.toBeInTheDocument();
  });
});
