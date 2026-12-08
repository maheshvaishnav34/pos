import { Inject, Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import type { DashboardFilterQueryDto } from './dto/dashboard-filter-query.dto.js';
import type {
  DashboardDateRangeDto,
  DashboardScopeMetadataDto,
  DashboardSummaryResponseDto,
  OrderAnalyticsResponseDto,
  OutletAnalyticsResponseDto,
  PeriodComparisonDto,
  PeriodComparisonResponseDto,
  RecentOrdersResponseDto,
  RevenueAnalyticsResponseDto,
  SalesAnalyticsResponseDto,
  TopProductsResponseDto,
} from './dto/dashboard-response.dto.js';
import type { RecentOrdersQueryDto } from './dto/recent-orders-query.dto.js';
import type { TopProductsQueryDto } from './dto/top-products-query.dto.js';
import {
  MENU_ANALYTICS_PORT,
  ORDER_ANALYTICS_PORT,
  PAYMENT_ANALYTICS_PORT,
  type AnalyticsScopeFilter,
  type DashboardDependencyStatus,
  type MenuAnalyticsPort,
  type OrderAnalyticsPort,
  type OrderSummaryAggregate,
  type PaymentAnalyticsPort,
} from './interfaces/analytics-source.interface.js';
import {
  DashboardPeriodPreset,
  type ResolvedDashboardScope,
  type ResolvedDateRange,
} from './interfaces/dashboard-query.interface.js';
import { DashboardCacheService } from './services/dashboard-cache.service.js';
import { DashboardScopeService } from './services/dashboard-scope.service.js';
import { TimezoneDateRangeService } from './services/timezone-date-range.service.js';

function roundToTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function computeAverage(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }
  return roundToTwo(numerator / denominator);
}

function computeGrowthPercentage(
  current: number,
  previous: number,
  isComplete: boolean,
): { growth: number | null; reliable: boolean; reason: string | null } {
  if (!isComplete) {
    return {
      growth: null,
      reliable: false,
      reason: 'Source dataset is incomplete for the full comparison period',
    };
  }
  if (previous === 0) {
    if (current === 0) {
      return { growth: 0, reliable: true, reason: null };
    }
    return {
      growth: null,
      reliable: false,
      reason:
        'Previous period value is zero; percentage growth is undefined (division by zero avoided)',
    };
  }
  return {
    growth: roundToTwo(((current - previous) / previous) * 100),
    reliable: true,
    reason: null,
  };
}

const REVENUE_FORMULAS: Record<string, string> = {
  grossSales: 'SUM(order_items.unit_price * order_items.quantity) across non-voided orders',
  discounts: 'SUM(orders.discount_amount) applied at order or item level',
  taxes: 'SUM(orders.tax_amount) collected across taxable orders',
  refunds: 'SUM(payments.refund_amount) across refunded/partially refunded transactions',
  netSales: 'grossSales - discounts - refunds (or net collected excluding taxes)',
  averageOrderValue: 'totalSales / completedOrders (0 when completedOrders = 0)',
};

@Injectable()
export class DashboardService {
  constructor(
    private readonly scopeService: DashboardScopeService,
    private readonly dateRangeService: TimezoneDateRangeService,
    private readonly cacheService: DashboardCacheService,
    @Inject(ORDER_ANALYTICS_PORT)
    private readonly orderAnalytics: OrderAnalyticsPort,
    @Inject(PAYMENT_ANALYTICS_PORT)
    private readonly paymentAnalytics: PaymentAnalyticsPort,
    @Inject(MENU_ANALYTICS_PORT)
    private readonly menuAnalytics: MenuAnalyticsPort,
  ) {}

  async getSummary(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<DashboardSummaryResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'summary',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<DashboardSummaryResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const activeOutlets = scope.authorizedOutlets.filter((o) => o.isActive).length;
    const totalOutlets = scope.authorizedOutlets.length;

    const currentFilter = this.toCurrentFilter(scope, dateRange);
    const previousFilter = this.toPreviousFilter(scope, dateRange);

    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const [currentAgg, previousAgg] =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await Promise.all([
            this.orderAnalytics.getSummaryMetrics(currentFilter),
            this.orderAnalytics.getSummaryMetrics(previousFilter),
          ])
        : [null, null];

    const periodComparison = this.buildPeriodComparison(currentAgg, previousAgg, dateRange);

    const response: DashboardSummaryResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      metrics: {
        totalSales: currentAgg ? roundToTwo(currentAgg.totalSales) : null,
        grossSales: currentAgg ? roundToTwo(currentAgg.grossSales) : null,
        netSales: currentAgg ? roundToTwo(currentAgg.netSales) : null,
        totalOrders: currentAgg ? currentAgg.totalOrders : null,
        completedOrders: currentAgg ? currentAgg.completedOrders : null,
        pendingOrders: currentAgg ? currentAgg.pendingOrders : null,
        cancelledOrders: currentAgg ? currentAgg.cancelledOrders : null,
        averageOrderValue: currentAgg
          ? computeAverage(currentAgg.totalSales, currentAgg.completedOrders)
          : null,
        totalTaxCollected: currentAgg ? roundToTwo(currentAgg.totalTaxCollected) : null,
        activeOutlets,
        totalOutlets,
      },
      periodComparison,
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getSalesAnalytics(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<SalesAnalyticsResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.LAST_7_DAYS,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'sales',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<SalesAnalyticsResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const currentFilter = this.toCurrentFilter(scope, dateRange);
    const previousFilter = this.toPreviousFilter(scope, dateRange);
    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;

    const [buckets, currentAgg, previousAgg] =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await Promise.all([
            this.orderAnalytics.getDailySalesBuckets(currentFilter),
            this.orderAnalytics.getSummaryMetrics(currentFilter),
            this.orderAnalytics.getSummaryMetrics(previousFilter),
          ])
        : [null, null, null];

    const bucketMap = new Map((buckets ?? []).map((b) => [b.localDate, b]));

    const series =
      buckets !== null
        ? dateRange.localDates.map((localDate) => {
            const point = bucketMap.get(localDate);
            const sales = point ? roundToTwo(point.sales) : 0;
            const orderCount = point ? point.orderCount : 0;
            return {
              date: localDate,
              sales,
              orderCount,
              averageOrderValue: computeAverage(sales, orderCount),
            };
          })
        : [];

    const totalSales =
      currentAgg !== null
        ? roundToTwo(currentAgg.totalSales)
        : buckets !== null
          ? roundToTwo(series.reduce((sum, item) => sum + (item.sales ?? 0), 0))
          : null;
    const numberOfOrders =
      currentAgg !== null
        ? currentAgg.totalOrders
        : buckets !== null
          ? series.reduce((sum, item) => sum + (item.orderCount ?? 0), 0)
          : null;
    const completedForAov = currentAgg ? currentAgg.completedOrders : (numberOfOrders ?? 0);

    const response: SalesAnalyticsResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      totalSales,
      numberOfOrders,
      averageOrderValue: totalSales !== null ? computeAverage(totalSales, completedForAov) : null,
      series,
      periodComparison: this.buildPeriodComparison(currentAgg, previousAgg, dateRange),
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getOrderAnalytics(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OrderAnalyticsResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'orders',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<OrderAnalyticsResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const currentFilter = this.toCurrentFilter(scope, dateRange);
    const previousFilter = this.toPreviousFilter(scope, dateRange);
    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;

    const [currentAgg, previousAgg, breakdown] =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await Promise.all([
            this.orderAnalytics.getSummaryMetrics(currentFilter),
            this.orderAnalytics.getSummaryMetrics(previousFilter),
            this.orderAnalytics.getOrderStatusBreakdown(currentFilter),
          ])
        : [null, null, null];

    const totalOrders = currentAgg ? currentAgg.totalOrders : null;
    const statusBreakdown =
      breakdown && totalOrders !== null
        ? breakdown.map((item) => ({
            status: item.status,
            count: item.count,
            percentage: totalOrders > 0 ? roundToTwo((item.count / totalOrders) * 100) : 0,
          }))
        : [];

    const response: OrderAnalyticsResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      totalOrders,
      completedOrders: currentAgg ? currentAgg.completedOrders : null,
      pendingOrders: currentAgg ? currentAgg.pendingOrders : null,
      cancelledOrders: currentAgg ? currentAgg.cancelledOrders : null,
      averageOrdersPerDay:
        totalOrders !== null ? computeAverage(totalOrders, dateRange.dayCount) : null,
      statusBreakdown,
      periodComparison: this.buildPeriodComparison(currentAgg, previousAgg, dateRange),
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getRevenueAnalytics(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RevenueAnalyticsResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'revenue',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<RevenueAnalyticsResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const currentFilter = this.toCurrentFilter(scope, dateRange);
    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const revenue =
      hasOutlets && this.paymentAnalytics.isAvailable()
        ? await this.paymentAnalytics.getRevenueMetrics(currentFilter)
        : null;

    const totalTendered = revenue
      ? revenue.paymentMethodBreakdown.reduce((sum, item) => sum + item.amount, 0)
      : 0;

    const paymentMethodBreakdown = revenue
      ? revenue.paymentMethodBreakdown.map((item) => ({
          method: item.method,
          amount: roundToTwo(item.amount),
          transactionCount: item.transactionCount,
          sharePercentage: totalTendered > 0 ? roundToTwo((item.amount / totalTendered) * 100) : 0,
        }))
      : [];

    const response: RevenueAnalyticsResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      metrics: {
        grossSales: revenue ? roundToTwo(revenue.grossSales) : null,
        discounts: revenue ? roundToTwo(revenue.discounts) : null,
        taxes: revenue ? roundToTwo(revenue.taxes) : null,
        refunds: revenue ? roundToTwo(revenue.refunds) : null,
        netSales: revenue ? roundToTwo(revenue.netSales) : null,
        paymentMethodBreakdown,
      },
      formulas: REVENUE_FORMULAS,
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getOutletAnalytics(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<OutletAnalyticsResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'outlets',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<OutletAnalyticsResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const currentFilter = this.toCurrentFilter(scope, dateRange);
    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const aggregates =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await this.orderAnalytics.getOutletSalesAggregates(currentFilter)
        : null;

    const aggByOutletId = new Map((aggregates ?? []).map((item) => [item.outletId, item]));
    const totalSalesAcrossOutlets =
      aggregates !== null ? aggregates.reduce((sum, item) => sum + item.sales, 0) : 0;

    const outlets = scope.authorizedOutlets
      .map((outlet) => {
        if (aggregates === null) {
          return {
            outletId: outlet.id,
            businessId: outlet.businessId,
            outletName: outlet.outletName,
            outletCode: outlet.outletCode,
            status: outlet.status,
            city: outlet.city,
            timezone: outlet.timezone,
            sales: null,
            ordersCount: null,
            averageOrderValue: null,
            salesSharePercentage: null,
          };
        }

        const agg = aggByOutletId.get(outlet.id);
        const sales = roundToTwo(agg?.sales ?? 0);
        const ordersCount = agg?.orderCount ?? 0;

        return {
          outletId: outlet.id,
          businessId: outlet.businessId,
          outletName: outlet.outletName,
          outletCode: outlet.outletCode,
          status: outlet.status,
          city: outlet.city,
          timezone: outlet.timezone,
          sales,
          ordersCount,
          averageOrderValue: computeAverage(sales, ordersCount),
          salesSharePercentage:
            totalSalesAcrossOutlets > 0 ? roundToTwo((sales / totalSalesAcrossOutlets) * 100) : 0,
        };
      })
      .sort(
        (a, b) => (b.sales ?? -1) - (a.sales ?? -1) || a.outletName.localeCompare(b.outletName),
      );

    const response: OutletAnalyticsResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      outlets,
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getRecentOrders(
    query: RecentOrdersQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<RecentOrdersResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const result =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await this.orderAnalytics.getRecentOrders({
            ...this.toCurrentFilter(scope, dateRange),
            status: query.status?.trim().toUpperCase(),
            page,
            limit,
          })
        : null;

    const total = result?.total ?? 0;

    return {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      items: result?.items ?? [],
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      dependencies: this.getDependenciesStatus(),
    };
  }

  async getTopProducts(
    query: TopProductsQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<TopProductsResponseDto> {
    const limit = query.limit ?? 10;

    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.LAST_7_DAYS,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'top-products',
      scope,
      dateRange,
      extra: { limit },
    });
    const cached = await this.cacheService.get<TopProductsResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const records =
      hasOutlets && this.menuAnalytics.isAvailable()
        ? await this.menuAnalytics.getTopProducts({
            ...this.toCurrentFilter(scope, dateRange),
            limit,
          })
        : null;

    const totalTopSales = (records ?? []).reduce((sum, item) => sum + item.salesAmount, 0);
    const products = (records ?? [])
      .slice()
      .sort((a, b) => b.quantitySold - a.quantitySold || b.salesAmount - a.salesAmount)
      .slice(0, limit)
      .map((item, idx) => ({
        rank: idx + 1,
        productId: item.productId,
        productName: item.productName,
        categoryName: item.categoryName,
        quantitySold: item.quantitySold,
        salesAmount: roundToTwo(item.salesAmount),
        salesSharePercentage:
          totalTopSales > 0 ? roundToTwo((item.salesAmount / totalTopSales) * 100) : 0,
      }));

    const response: TopProductsResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      products,
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  async getPeriodComparison(
    query: DashboardFilterQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PeriodComparisonResponseDto> {
    const { scope, dateRange } = await this.resolveContext(
      actor,
      query,
      DashboardPeriodPreset.TODAY,
      meta,
    );

    const cacheKey = this.cacheService.buildKey({
      endpoint: 'comparison',
      scope,
      dateRange,
    });
    const cached = await this.cacheService.get<PeriodComparisonResponseDto>(cacheKey);
    if (cached) {
      return cached;
    }

    const hasOutlets = scope.outletIds.length > 0 && scope.businessIds.length > 0;
    const [currentAgg, previousAgg] =
      hasOutlets && this.orderAnalytics.isAvailable()
        ? await Promise.all([
            this.orderAnalytics.getSummaryMetrics(this.toCurrentFilter(scope, dateRange)),
            this.orderAnalytics.getSummaryMetrics(this.toPreviousFilter(scope, dateRange)),
          ])
        : [null, null];

    const response: PeriodComparisonResponseDto = {
      scope: this.toScopeMetadataDto(scope),
      dateRange: this.toDateRangeDto(dateRange),
      comparison: this.buildPeriodComparison(currentAgg, previousAgg, dateRange),
      dependencies: this.getDependenciesStatus(),
    };

    await this.cacheService.setWithTags(cacheKey, response, {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
    });

    return response;
  }

  private async resolveContext(
    actor: AuthenticatedUser,
    query: DashboardFilterQueryDto,
    defaultPeriod: DashboardPeriodPreset,
    meta: RequestMetadata,
  ): Promise<{ scope: ResolvedDashboardScope; dateRange: ResolvedDateRange }> {
    const scope = await this.scopeService.resolveScope(
      actor,
      {
        businessId: query.businessId,
        outletId: query.outletId,
        timezone: query.timezone,
      },
      meta,
    );

    const dateRange = this.dateRangeService.resolveDateRange({
      period: query.period,
      defaultPeriod,
      startDate: query.startDate,
      endDate: query.endDate,
      timezone: scope.timezone,
    });

    return { scope, dateRange };
  }

  private toCurrentFilter(
    scope: ResolvedDashboardScope,
    dateRange: ResolvedDateRange,
  ): AnalyticsScopeFilter {
    return {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      timezone: dateRange.timezone,
    };
  }

  private toPreviousFilter(
    scope: ResolvedDashboardScope,
    dateRange: ResolvedDateRange,
  ): AnalyticsScopeFilter {
    return {
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
      startDate: dateRange.previousStartDate,
      endDate: dateRange.previousEndDate,
      timezone: dateRange.timezone,
    };
  }

  private buildPeriodComparison(
    current: OrderSummaryAggregate | null,
    previous: OrderSummaryAggregate | null,
    dateRange: ResolvedDateRange,
  ): PeriodComparisonDto {
    if (!current || !previous) {
      return {
        isDataAvailable: false,
        isGrowthReliable: false,
        reason: 'Orders analytics source is not implemented yet (pending Step 5 Orders module)',
        previousStartLocalDate: dateRange.previousStartLocalDate,
        previousEndLocalDate: dateRange.previousEndLocalDate,
        currentPeriodSales: null,
        previousPeriodSales: null,
        salesGrowthPercentage: null,
        currentPeriodOrders: null,
        previousPeriodOrders: null,
        orderGrowthPercentage: null,
      };
    }

    const isComplete = current.isComplete !== false && previous.isComplete !== false;
    const salesGrowth = computeGrowthPercentage(
      current.totalSales,
      previous.totalSales,
      isComplete,
    );
    const orderGrowth = computeGrowthPercentage(
      current.totalOrders,
      previous.totalOrders,
      isComplete,
    );

    return {
      isDataAvailable: true,
      isGrowthReliable: salesGrowth.reliable && orderGrowth.reliable,
      reason: salesGrowth.reason ?? orderGrowth.reason,
      previousStartLocalDate: dateRange.previousStartLocalDate,
      previousEndLocalDate: dateRange.previousEndLocalDate,
      currentPeriodSales: roundToTwo(current.totalSales),
      previousPeriodSales: roundToTwo(previous.totalSales),
      salesGrowthPercentage: salesGrowth.growth,
      currentPeriodOrders: current.totalOrders,
      previousPeriodOrders: previous.totalOrders,
      orderGrowthPercentage: orderGrowth.growth,
    };
  }

  private toScopeMetadataDto(scope: ResolvedDashboardScope): DashboardScopeMetadataDto {
    return {
      scopeType: scope.scopeType,
      businessIds: scope.businessIds,
      outletIds: scope.outletIds,
      currency: scope.currency,
      timezone: scope.timezone,
    };
  }

  private toDateRangeDto(dateRange: ResolvedDateRange): DashboardDateRangeDto {
    return {
      period: dateRange.period,
      timezone: dateRange.timezone,
      startLocalDate: dateRange.startLocalDate,
      endLocalDate: dateRange.endLocalDate,
      dayCount: dateRange.dayCount,
      startUtc: dateRange.startDate,
      endUtc: dateRange.endDate,
    };
  }

  private getDependenciesStatus(): DashboardDependencyStatus[] {
    const ordersAvailable = this.orderAnalytics.isAvailable();
    const paymentsAvailable = this.paymentAnalytics.isAvailable();
    const menuAvailable = this.menuAnalytics.isAvailable();

    return [
      {
        module: 'businesses',
        status: 'READY',
        requiredStep: 'Step 3 (Business & Outlet Management)',
        note: 'Active business metadata, timezone, and currency settings available',
      },
      {
        module: 'outlets',
        status: 'READY',
        requiredStep: 'Step 3 (Business & Outlet Management)',
        note: 'Active outlet counts, metadata, and outlet timezone settings available',
      },
      {
        module: 'orders',
        status: ordersAvailable ? 'READY' : 'NOT_IMPLEMENTED',
        requiredStep: 'Future Step (POS & Orders Module)',
        note: ordersAvailable
          ? 'Live order analytics source connected'
          : 'Order count, sales totals, status breakdown, and recent orders await Orders module',
      },
      {
        module: 'payments',
        status: paymentsAvailable ? 'READY' : 'NOT_IMPLEMENTED',
        requiredStep: 'Future Step (Billing & Payments Module)',
        note: paymentsAvailable
          ? 'Live payment analytics source connected'
          : 'Gross/net revenue, discounts, taxes, refunds, and payment method breakdown await Billing & Payments module',
      },
      {
        module: 'menu',
        status: menuAvailable ? 'READY' : 'NOT_IMPLEMENTED',
        requiredStep: 'Future Step (Menu & Order Items Module)',
        note: menuAvailable
          ? 'Live menu analytics source connected'
          : 'Top-selling product quantities and sales amounts await Menu and Order Items modules',
      },
    ];
  }
}
