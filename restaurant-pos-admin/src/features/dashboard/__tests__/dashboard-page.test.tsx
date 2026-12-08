import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { DashboardPage } from '../pages/DashboardPage.js';

const ownerUser: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Owner User',
  email: 'owner@spicegarden.in',
  username: 'owner1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [],
  permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.BILLING_VIEW],
  businesses: [{ businessId: 'b-1', isOwner: true, isActive: true }],
  outlets: [{ outletId: 'o-1', businessId: 'b-1', isActive: true }],
};

const inventoryManagerWithoutBilling: AuthenticatedUser = {
  ...ownerUser,
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Inventory Manager',
  permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.INVENTORY_VIEW, PERMISSIONS.REPORTS_VIEW],
};

const sharedScope = {
  scopeType: 'BUSINESS' as const,
  businessIds: ['b-1'],
  outletIds: ['o-1'],
  currency: 'INR',
  timezone: 'Asia/Kolkata',
};

const sharedDateRange = {
  period: 'TODAY' as const,
  timezone: 'Asia/Kolkata',
  startLocalDate: '2026-11-28',
  endLocalDate: '2026-11-28',
  dayCount: 1,
  startUtc: '2026-11-27T18:30:00.000Z',
  endUtc: '2026-11-28T18:29:59.999Z',
};

const pendingDependencies = [
  {
    module: 'businesses',
    status: 'READY',
    requiredStep: 'Step 3',
    note: 'Active business metadata available',
  },
  {
    module: 'outlets',
    status: 'READY',
    requiredStep: 'Step 3',
    note: 'Active outlet counts available',
  },
  {
    module: 'orders',
    status: 'NOT_IMPLEMENTED',
    requiredStep: 'Future Step (POS & Orders Module)',
    note: 'Order metrics await Orders module',
  },
  {
    module: 'payments',
    status: 'NOT_IMPLEMENTED',
    requiredStep: 'Future Step (Billing & Payments Module)',
    note: 'Payment breakdown awaits Billing module',
  },
];

let revenueCallCount = 0;

const server = setupServer(
  http.get('/api/v1/dashboard/summary', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        metrics: {
          totalSales: null,
          grossSales: null,
          netSales: null,
          totalOrders: null,
          completedOrders: null,
          pendingOrders: null,
          cancelledOrders: null,
          averageOrderValue: null,
          totalTaxCollected: null,
          activeOutlets: 2,
          totalOutlets: 3,
        },
        periodComparison: {
          isDataAvailable: false,
          isGrowthReliable: false,
          reason: 'Orders not implemented',
          previousStartLocalDate: '2026-11-27',
          previousEndLocalDate: '2026-11-27',
          currentPeriodSales: null,
          previousPeriodSales: null,
          salesGrowthPercentage: null,
          currentPeriodOrders: null,
          previousPeriodOrders: null,
          orderGrowthPercentage: null,
        },
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/summary',
    }),
  ),
  http.get('/api/v1/dashboard/sales', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        totalSales: null,
        numberOfOrders: null,
        averageOrderValue: null,
        series: [],
        periodComparison: {
          isDataAvailable: false,
          isGrowthReliable: false,
          reason: null,
          previousStartLocalDate: '2026-11-27',
          previousEndLocalDate: '2026-11-27',
          currentPeriodSales: null,
          previousPeriodSales: null,
          salesGrowthPercentage: null,
          currentPeriodOrders: null,
          previousPeriodOrders: null,
          orderGrowthPercentage: null,
        },
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/sales',
    }),
  ),
  http.get('/api/v1/dashboard/orders', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        totalOrders: null,
        completedOrders: null,
        pendingOrders: null,
        cancelledOrders: null,
        averageOrdersPerDay: null,
        statusBreakdown: [],
        periodComparison: {
          isDataAvailable: false,
          isGrowthReliable: false,
          reason: null,
          previousStartLocalDate: '2026-11-27',
          previousEndLocalDate: '2026-11-27',
          currentPeriodSales: null,
          previousPeriodSales: null,
          salesGrowthPercentage: null,
          currentPeriodOrders: null,
          previousPeriodOrders: null,
          orderGrowthPercentage: null,
        },
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/orders',
    }),
  ),
  http.get('/api/v1/dashboard/revenue', () => {
    revenueCallCount += 1;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        metrics: {
          grossSales: null,
          discounts: null,
          taxes: null,
          refunds: null,
          netSales: null,
          paymentMethodBreakdown: [],
        },
        formulas: {},
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/revenue',
    });
  }),
  http.get('/api/v1/dashboard/outlets', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        outlets: [
          {
            outletId: 'o-1',
            businessId: 'b-1',
            outletName: 'Spice Garden Indiranagar',
            outletCode: 'SG_IND_01',
            status: 'ACTIVE',
            city: 'Bengaluru',
            timezone: 'Asia/Kolkata',
            sales: null,
            ordersCount: null,
            averageOrderValue: null,
            salesSharePercentage: null,
          },
        ],
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/outlets',
    }),
  ),
  http.get('/api/v1/dashboard/recent-orders', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        items: [],
        meta: { total: 0, page: 1, limit: 10, totalPages: 1 },
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/recent-orders',
    }),
  ),
  http.get('/api/v1/dashboard/top-products', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'ok',
      data: {
        scope: sharedScope,
        dateRange: sharedDateRange,
        products: [],
        dependencies: pendingDependencies,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/dashboard/top-products',
    }),
  ),
);

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().clearSession();
  revenueCallCount = 0;
});
afterAll(() => server.close());

describe('DashboardPage (Step 3)', () => {
  it('renders live outlet metrics cleanly while safely displaying NOT_IMPLEMENTED dependencies', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: ownerUser });
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('2 / 3')).toBeInTheDocument();
    });

    expect(screen.getByText('Spice Garden Indiranagar')).toBeInTheDocument();
    expect(screen.getByText('ORDERS (Future Step (POS & Orders Module))')).toBeInTheDocument();
    expect(screen.getByText('Revenue analytics pending Payments module')).toBeInTheDocument();
    expect(revenueCallCount).toBe(1);
  });

  it('skips /dashboard/revenue API request when user lacks billing.view permission', async () => {
    useAuthStore
      .getState()
      .setSession({ accessToken: 'tok', user: inventoryManagerWithoutBilling });
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Billing permission required')).toBeInTheDocument();
    });

    expect(revenueCallCount).toBe(0);
  });

  it('renders populated sales, comparison percentage, and top products when data exists', async () => {
    useAuthStore.getState().setSession({ accessToken: 'tok', user: ownerUser });
    server.use(
      http.get('/api/v1/dashboard/summary', () =>
        HttpResponse.json({
          success: true,
          statusCode: 200,
          message: 'ok',
          data: {
            scope: sharedScope,
            dateRange: sharedDateRange,
            metrics: {
              totalSales: 25400.5,
              grossSales: 27000,
              netSales: 24200.5,
              totalOrders: 42,
              completedOrders: 38,
              pendingOrders: 3,
              cancelledOrders: 1,
              averageOrderValue: 668.43,
              totalTaxCollected: 1200,
              activeOutlets: 2,
              totalOutlets: 2,
            },
            periodComparison: {
              isDataAvailable: true,
              isGrowthReliable: true,
              reason: null,
              previousStartLocalDate: '2026-11-27',
              previousEndLocalDate: '2026-11-27',
              currentPeriodSales: 25400.5,
              previousPeriodSales: 21000,
              salesGrowthPercentage: 21.4,
              currentPeriodOrders: 42,
              previousPeriodOrders: 35,
              orderGrowthPercentage: 20.0,
            },
            dependencies: [
              { module: 'businesses', status: 'READY', requiredStep: 'Step 3', note: 'Ready' },
              { module: 'outlets', status: 'READY', requiredStep: 'Step 3', note: 'Ready' },
              { module: 'orders', status: 'READY', requiredStep: 'Step 7', note: 'Ready' },
              { module: 'payments', status: 'READY', requiredStep: 'Step 9', note: 'Ready' },
              { module: 'menu', status: 'READY', requiredStep: 'Step 5', note: 'Ready' },
            ],
          },
          timestamp: new Date().toISOString(),
          path: '/api/v1/dashboard/summary',
        }),
      ),
      http.get('/api/v1/dashboard/top-products', () =>
        HttpResponse.json({
          success: true,
          statusCode: 200,
          message: 'ok',
          data: {
            scope: sharedScope,
            dateRange: sharedDateRange,
            products: [
              {
                rank: 1,
                productId: 'p-1',
                productName: 'Paneer Tikka Masala',
                categoryName: 'Main Course',
                quantitySold: 24,
                salesAmount: 6720,
                salesSharePercentage: 45.2,
              },
            ],
            dependencies: [],
          },
          timestamp: new Date().toISOString(),
          path: '/api/v1/dashboard/top-products',
        }),
      ),
    );

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Paneer Tikka Masala')).toBeInTheDocument();
      expect(screen.getByText('21.4%')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
    });
  });
});
