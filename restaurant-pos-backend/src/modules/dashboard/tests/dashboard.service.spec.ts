import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { OutletStatus, RoleScope, UserStatus } from '../../../generated/prisma/enums.js';
import { DashboardService } from '../dashboard.service.js';
import type {
  MenuAnalyticsPort,
  OrderAnalyticsPort,
  PaymentAnalyticsPort,
} from '../interfaces/analytics-source.interface.js';
import { DashboardPeriodPreset } from '../interfaces/dashboard-query.interface.js';
import { DashboardCacheService } from '../services/dashboard-cache.service.js';
import type { DashboardScopeService } from '../services/dashboard-scope.service.js';
import { TimezoneDateRangeService } from '../services/timezone-date-range.service.js';

const ownerActor: AuthenticatedUser = {
  id: 'owner-a',
  name: 'Owner A',
  email: 'ownera@test.com',
  username: 'ownera',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [
    {
      id: 'role-owner',
      code: 'BUSINESS_OWNER',
      name: 'Business Owner',
      scope: RoleScope.BUSINESS,
      hierarchyLevel: 10,
      businessId: 'biz-a',
      outletId: null,
    },
  ],
  permissions: ['dashboard.view', 'billing.view'],
  businesses: [{ businessId: 'biz-a', isOwner: true, isActive: true }],
  outlets: [],
};

describe('DashboardService', () => {
  let scopeService: { resolveScope: ReturnType<typeof vi.fn> };
  let dateRangeService: TimezoneDateRangeService;
  let cacheService: DashboardCacheService;
  let orderAnalytics: {
    isAvailable: ReturnType<typeof vi.fn>;
    getSummaryMetrics: ReturnType<typeof vi.fn>;
    getDailySalesBuckets: ReturnType<typeof vi.fn>;
    getOrderStatusBreakdown: ReturnType<typeof vi.fn>;
    getOutletSalesAggregates: ReturnType<typeof vi.fn>;
    getRecentOrders: ReturnType<typeof vi.fn>;
  };
  let paymentAnalytics: {
    isAvailable: ReturnType<typeof vi.fn>;
    getRevenueMetrics: ReturnType<typeof vi.fn>;
  };
  let menuAnalytics: {
    isAvailable: ReturnType<typeof vi.fn>;
    getTopProducts: ReturnType<typeof vi.fn>;
  };
  let service: DashboardService;

  beforeEach(() => {
    scopeService = {
      resolveScope: vi.fn().mockResolvedValue({
        actorUserId: ownerActor.id,
        isSuperAdmin: false,
        scopeType: 'BUSINESS',
        businessIds: ['biz-a'],
        outletIds: ['outlet-a1', 'outlet-a2'],
        authorizedOutlets: [
          {
            id: 'outlet-a1',
            businessId: 'biz-a',
            outletName: 'Downtown',
            outletCode: 'DT',
            status: OutletStatus.ACTIVE,
            isActive: true,
            city: 'Bengaluru',
            timezone: 'Asia/Kolkata',
          },
          {
            id: 'outlet-a2',
            businessId: 'biz-a',
            outletName: 'Airport',
            outletCode: 'AP',
            status: OutletStatus.INACTIVE,
            isActive: false,
            city: 'Bengaluru',
            timezone: 'Asia/Kolkata',
          },
        ],
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        authorizationSignature: 'sig-owner',
      }),
    };

    dateRangeService = new TimezoneDateRangeService();
    cacheService = new DashboardCacheService();

    orderAnalytics = {
      isAvailable: vi.fn().mockReturnValue(false),
      getSummaryMetrics: vi.fn().mockResolvedValue(null),
      getDailySalesBuckets: vi.fn().mockResolvedValue(null),
      getOrderStatusBreakdown: vi.fn().mockResolvedValue(null),
      getOutletSalesAggregates: vi.fn().mockResolvedValue(null),
      getRecentOrders: vi.fn().mockResolvedValue(null),
    };
    paymentAnalytics = {
      isAvailable: vi.fn().mockReturnValue(false),
      getRevenueMetrics: vi.fn().mockResolvedValue(null),
    };
    menuAnalytics = {
      isAvailable: vi.fn().mockReturnValue(false),
      getTopProducts: vi.fn().mockResolvedValue(null),
    };

    service = new DashboardService(
      scopeService as unknown as DashboardScopeService,
      dateRangeService,
      cacheService,
      orderAnalytics as unknown as OrderAnalyticsPort,
      paymentAnalytics as unknown as PaymentAnalyticsPort,
      menuAnalytics as unknown as MenuAnalyticsPort,
    );
  });

  it('returns non-fabricated null metrics and dependency notices when future modules are not implemented', async () => {
    const summary = await service.getSummary({}, ownerActor, {});

    expect(summary.metrics.activeOutlets).toBe(1);
    expect(summary.metrics.totalOutlets).toBe(2);
    expect(summary.metrics.totalSales).toBeNull();
    expect(summary.metrics.totalOrders).toBeNull();
    expect(summary.periodComparison.isDataAvailable).toBe(false);
    expect(summary.periodComparison.salesGrowthPercentage).toBeNull();
    expect(summary.dependencies.find((d) => d.module === 'orders')?.status).toBe('NOT_IMPLEMENTED');
  });

  it('handles division by zero, zero-filled daily buckets, and incomplete comparison sources safely when order/payment fixtures exist', async () => {
    orderAnalytics.isAvailable.mockReturnValue(true);
    orderAnalytics.getSummaryMetrics
      .mockResolvedValueOnce({
        totalSales: 5000,
        grossSales: 5400,
        netSales: 4750,
        totalOrders: 10,
        completedOrders: 0,
        pendingOrders: 10,
        cancelledOrders: 0,
        totalTaxCollected: 250,
        isComplete: true,
      })
      .mockResolvedValueOnce({
        totalSales: 0,
        grossSales: 0,
        netSales: 0,
        totalOrders: 0,
        completedOrders: 0,
        pendingOrders: 0,
        cancelledOrders: 0,
        totalTaxCollected: 0,
        isComplete: true,
      });

    const summary = await service.getSummary(
      { period: DashboardPeriodPreset.TODAY },
      ownerActor,
      {},
    );
    expect(summary.metrics.averageOrderValue).toBe(0);
    expect(summary.periodComparison.salesGrowthPercentage).toBeNull();
    expect(summary.periodComparison.isGrowthReliable).toBe(false);

    // Incomplete comparison source must never report misleading growth
    orderAnalytics.getSummaryMetrics
      .mockResolvedValueOnce({
        totalSales: 1000,
        grossSales: 1000,
        netSales: 1000,
        totalOrders: 5,
        completedOrders: 5,
        pendingOrders: 0,
        cancelledOrders: 0,
        totalTaxCollected: 50,
        isComplete: true,
      })
      .mockResolvedValueOnce({
        totalSales: 500,
        grossSales: 500,
        netSales: 500,
        totalOrders: 2,
        completedOrders: 2,
        pendingOrders: 0,
        cancelledOrders: 0,
        totalTaxCollected: 25,
        isComplete: false,
      });

    const comp = await service.getPeriodComparison(
      { startDate: '2026-11-20', endDate: '2026-11-21' },
      ownerActor,
      {},
    );
    expect(comp.comparison.isGrowthReliable).toBe(false);
    expect(comp.comparison.salesGrowthPercentage).toBeNull();

    // Daily sales buckets zero-fill gaps cleanly across custom dates
    orderAnalytics.getDailySalesBuckets.mockResolvedValueOnce([
      { localDate: '2026-11-20', sales: 1200, orderCount: 3 },
      { localDate: '2026-11-22', sales: 2400, orderCount: 4 },
    ]);
    orderAnalytics.getSummaryMetrics
      .mockResolvedValueOnce({
        totalSales: 3600,
        grossSales: 3600,
        netSales: 3400,
        totalOrders: 7,
        completedOrders: 7,
        pendingOrders: 0,
        cancelledOrders: 0,
        totalTaxCollected: 200,
      })
      .mockResolvedValueOnce({
        totalSales: 1800,
        grossSales: 1800,
        netSales: 1700,
        totalOrders: 5,
        completedOrders: 5,
        pendingOrders: 0,
        cancelledOrders: 0,
        totalTaxCollected: 100,
      });

    const sales = await service.getSalesAnalytics(
      { startDate: '2026-11-20', endDate: '2026-11-22' },
      ownerActor,
      {},
    );
    expect(sales.series).toEqual([
      { date: '2026-11-20', sales: 1200, orderCount: 3, averageOrderValue: 400 },
      { date: '2026-11-21', sales: 0, orderCount: 0, averageOrderValue: 0 },
      { date: '2026-11-22', sales: 2400, orderCount: 4, averageOrderValue: 600 },
    ]);
    expect(sales.periodComparison.salesGrowthPercentage).toBe(100);
    expect(sales.periodComparison.orderGrowthPercentage).toBe(40);
  });

  it('computes revenue breakdown, outlet performance share, paginated recent orders, and top products', async () => {
    paymentAnalytics.isAvailable.mockReturnValue(true);
    paymentAnalytics.getRevenueMetrics.mockResolvedValueOnce({
      grossSales: 10000,
      discounts: 500,
      taxes: 475,
      refunds: 200,
      netSales: 9300,
      paymentMethodBreakdown: [
        { method: 'UPI', amount: 6000, transactionCount: 12 },
        { method: 'CARD', amount: 4000, transactionCount: 6 },
      ],
    });

    const revenue = await service.getRevenueAnalytics({}, ownerActor, {});
    expect(revenue.metrics.netSales).toBe(9300);
    expect(revenue.metrics.paymentMethodBreakdown[0].sharePercentage).toBe(60);

    orderAnalytics.isAvailable.mockReturnValue(true);
    orderAnalytics.getOutletSalesAggregates.mockResolvedValueOnce([
      { outletId: 'outlet-a1', sales: 8000, orderCount: 20 },
    ]);
    const outlets = await service.getOutletAnalytics({}, ownerActor, {});
    expect(outlets.outlets).toHaveLength(2);
    expect(outlets.outlets[0]).toMatchObject({
      outletId: 'outlet-a1',
      sales: 8000,
      ordersCount: 20,
      averageOrderValue: 400,
      salesSharePercentage: 100,
    });
    expect(outlets.outlets[1]).toMatchObject({
      outletId: 'outlet-a2',
      sales: 0,
      ordersCount: 0,
      salesSharePercentage: 0,
    });

    orderAnalytics.getRecentOrders.mockResolvedValueOnce({
      items: [
        {
          id: 'ord-1',
          orderNumber: 'ORD-001',
          businessId: 'biz-a',
          outletId: 'outlet-a1',
          outletName: 'Downtown',
          status: 'COMPLETED',
          totalAmount: 450,
          taxAmount: 22.5,
          discountAmount: 0,
          paymentStatus: 'PAID',
          createdAt: new Date(),
        },
      ],
      total: 25,
    });

    const recent = await service.getRecentOrders({ page: 2, limit: 10 }, ownerActor, {});
    expect(recent.meta).toEqual({ total: 25, page: 2, limit: 10, totalPages: 3 });
    expect(recent.items).toHaveLength(1);

    menuAnalytics.isAvailable.mockReturnValue(true);
    menuAnalytics.getTopProducts.mockResolvedValueOnce([
      {
        productId: 'prod-1',
        productName: 'Paneer Tikka',
        categoryName: 'Starters',
        quantitySold: 40,
        salesAmount: 12000,
      },
      {
        productId: 'prod-2',
        productName: 'Masala Chai',
        categoryName: 'Beverages',
        quantitySold: 60,
        salesAmount: 6000,
      },
    ]);

    const topProducts = await service.getTopProducts({ limit: 5 }, ownerActor, {});
    expect(topProducts.products[0].productName).toBe('Masala Chai');
    expect(topProducts.products[0].rank).toBe(1);
    expect(topProducts.products[1].salesSharePercentage).toBe(66.67);
  });
});
