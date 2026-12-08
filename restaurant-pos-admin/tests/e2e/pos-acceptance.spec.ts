import { expect, test, type Page } from '@playwright/test';

const BUSINESS_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const INVOICE_ID = '33333333-3333-4333-8333-333333333333';

function buildSessionUser(roleCode: string, permissions: string[]) {
  return {
    id: 'user-e2e-1',
    email: `${roleCode.toLowerCase()}@petpooja.local`,
    username: roleCode.toLowerCase(),
    name: `E2E ${roleCode}`,
    status: 'ACTIVE',
    roleAssignments: [{ roleCode, businessId: BUSINESS_ID, outletId: OUTLET_ID }],
    permissions,
    businesses: [
      { id: BUSINESS_ID, name: 'Spice Garden Hospitality', code: 'SPICE01', status: 'ACTIVE' },
    ],
    outlets: [
      {
        id: OUTLET_ID,
        businessId: BUSINESS_ID,
        name: 'Spice Garden Flagship',
        code: 'SG-MUM',
        timezone: 'Asia/Kolkata',
        status: 'ACTIVE',
      },
    ],
  };
}

async function mockPosApi(
  page: Page,
  user: ReturnType<typeof buildSessionUser>,
  options: { syncSpy?: (body: unknown) => void } = {},
) {
  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    const json = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data }),
      });

    if (path.endsWith('/auth/refresh')) {
      return json({ accessToken: 'e2e-access-token', user });
    }
    if (path.endsWith('/auth/me')) {
      return json(user);
    }
    if (path.endsWith('/health')) {
      return json({ status: 'ok', database: 'up', redis: 'up' });
    }
    if (path.includes('/day-end/current')) {
      return json({
        id: 'day-1',
        outletId: OUTLET_ID,
        businessDate: '2026-12-01',
        status: 'OPEN',
        cashVariance: null,
      });
    }
    if (path.includes('/day-end/history')) {
      return json({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
    }
    if (path.includes('/menu/categories')) {
      return json({
        items: [
          {
            id: 'cat-1',
            businessId: BUSINESS_ID,
            name: 'Starters',
            sortOrder: 1,
            status: 'ACTIVE',
          },
        ],
        meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });
    }
    if (path.includes('/menu/items')) {
      return json({
        items: [
          {
            id: 'item-1',
            businessId: BUSINESS_ID,
            categoryId: 'cat-1',
            name: 'Paneer Tikka Masala',
            shortCode: 'PTM',
            itemType: 'VEG',
            basePrice: '320.00',
            status: 'ACTIVE',
            variants: [],
          },
        ],
        meta: { page: 1, limit: 50, total: 1, totalPages: 1 },
      });
    }
    if (path.includes('/tables')) {
      return json([
        {
          id: 'tbl-1',
          outletId: OUTLET_ID,
          sectionId: 'sec-1',
          tableNumber: 'T1',
          capacity: 4,
          status: 'AVAILABLE',
        },
      ]);
    }
    if (path.includes('/pos-config')) {
      return json({ discountLimit: '15', voidRequiresManagerPin: true, taxMode: 'EXCLUSIVE' });
    }
    if (path.endsWith(`/outlets/${OUTLET_ID}/orders`) && method === 'POST') {
      return json(
        {
          id: 'ord-1',
          outletId: OUTLET_ID,
          orderNumber: 'POS-1001',
          status: 'DRAFT',
          totalAmount: '320.00',
        },
        201,
      );
    }
    if (path.endsWith('/orders/ord-1/items') && method === 'POST') {
      return json({ id: 'ord-1', orderNumber: 'POS-1001' });
    }
    if (path.endsWith('/orders/ord-1/kot') && method === 'POST') {
      return json({ kotNumber: 'KOT-001', status: 'SENT' });
    }
    if (path.includes('/orders/sync-offline') && method === 'POST') {
      const parsed = route.request().postDataJSON();
      options.syncSpy?.(parsed);
      return json({
        syncedCount: parsed?.entries?.length ?? 1,
        results: (parsed?.entries ?? []).map(
          (e: { clientTempId: string; idempotencyKey: string }) => ({
            clientTempId: e.clientTempId,
            idempotencyKey: e.idempotencyKey,
            status: 'SYNCED',
            orderId: 'ord-off-1',
            orderNumber: 'OFF-101',
          }),
        ),
      });
    }
    if (path.includes('/kds/stations')) {
      return json([{ id: 'st-1', name: 'Hot Kitchen', code: 'HOT' }]);
    }
    if (path.includes('/kds')) {
      return json({
        activeKots: [
          {
            id: 'kot-1',
            orderId: 'ord-1',
            outletId: OUTLET_ID,
            kotNumber: 'KOT-001',
            status: 'SENT',
            stationCode: 'HOT',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            order: {
              id: 'ord-1',
              orderNumber: 'POS-1001',
              orderType: 'DINE_IN',
              status: 'CONFIRMED',
              tableId: 'tbl-1',
              tableNumber: 'T1',
            },
            items: [
              {
                id: 'ki-1',
                menuItemId: 'item-1',
                categoryId: 'cat-1',
                name: 'Paneer Tikka Masala',
                variantName: null,
                quantity: 1,
                status: 'PENDING',
              },
            ],
          },
        ],
      });
    }
    if (path.includes('/public/receipts/')) {
      return json({
        invoiceNumber: 'INV-2026-001',
        issuedAt: new Date().toISOString(),
        status: 'PAID',
        subtotal: '320.00',
        discountAmount: '0.00',
        taxAmount: '16.00',
        totalAmount: '336.00',
        outlet: { name: 'Spice Garden Flagship', gstin: '27AAAAA0000A1Z5' },
        items: [{ id: 'ri-1', name: 'Paneer Tikka Masala', quantity: 1, lineTotal: '320.00' }],
      });
    }
    if (path.includes('/consolidated/')) {
      return json({
        netSales: '45200.00',
        grossSales: '48000.00',
        totalOrders: 120,
        outlets: [
          {
            outletId: OUTLET_ID,
            outletName: 'Spice Garden Flagship',
            outletCode: 'SG-MUM',
            orderCount: 120,
            completedOrdersCount: 118,
            netSales: '45200.00',
            averageOrderValue: '376.67',
            paymentsCollected: '45200.00',
            unacknowledgedAlerts: 0,
            attendanceWorkMinutes: 1440,
          },
        ],
      });
    }

    return json({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 1 } });
  });
}

test.describe('Petpooja POS Acceptance Suite (PDF 2 §15)', () => {
  test('Role isolation blocks Cashier from Platform Admin & Accountant from Menu editing', async ({
    page,
  }) => {
    const cashier = buildSessionUser('CASHIER', ['orders.view', 'orders.create', 'payments.view']);
    await mockPosApi(page, cashier);

    await page.goto('/platform/tenants');
    await expect(page.getByText(/Access Denied|403|Forbidden/i)).toBeVisible();

    const accountant = buildSessionUser('ACCOUNTANT', ['reports.finance', 'expenses.view']);
    await mockPosApi(page, accountant);

    await page.goto('/menu/items');
    await expect(page.getByText(/Access Denied|403|Forbidden/i)).toBeVisible();
  });

  test('End-to-end POS -> KDS -> Public Digital Receipt -> Consolidated Rollup', async ({
    page,
  }) => {
    const superAdmin = buildSessionUser('SUPER_ADMIN', ['*']);
    await mockPosApi(page, superAdmin);

    await page.goto('/pos');
    await expect(page.getByText('Paneer Tikka Masala')).toBeVisible();
    await page.getByText('Paneer Tikka Masala').click();
    await page.getByRole('button', { name: /KOT \[F8\]/i }).click();

    await page.goto('/kitchen/display');
    await expect(page.getByText('KOT-001')).toBeVisible();
    await expect(page.getByText(/Kitchen Load:/i)).toBeVisible();

    await page.goto(`/receipt/${INVOICE_ID}`);
    await expect(page.getByText('INV-2026-001')).toBeVisible();
    await expect(page.getByRole('button', { name: /Download PDF/i })).toBeVisible();

    await page.goto('/consolidated');
    await expect(page.getByText('Multi-Outlet Consolidated Dashboard')).toBeVisible();
    await expect(page.getByText('SG-MUM')).toBeVisible();
  });

  test('Offline mode queues POS order and replays idempotently once network returns', async ({
    page,
    context,
  }) => {
    const syncPayloads: unknown[] = [];
    const manager = buildSessionUser('MANAGER', [
      'orders.create',
      'orders.view',
      'menu.view',
      'tables.view',
      'settings.view',
    ]);
    await mockPosApi(page, manager, { syncSpy: (body) => syncPayloads.push(body) });

    await page.goto('/pos');
    await expect(page.getByText('Paneer Tikka Masala')).toBeVisible();

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    await page.getByText('Paneer Tikka Masala').click();
    await page.getByRole('button', { name: /KOT \[F8\]/i }).click();
    await expect(page.getByText(/Sync 1 Offline/i)).toBeVisible();

    await context.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));

    await expect.poll(() => syncPayloads.length, { timeout: 5000 }).toBeGreaterThan(0);
    await expect(page.getByText(/Sync 1 Offline/i)).toHaveCount(0);
  });
});
