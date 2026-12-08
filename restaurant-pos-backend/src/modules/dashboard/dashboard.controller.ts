import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { DashboardService } from './dashboard.service.js';
import { DashboardFilterQueryDto } from './dto/dashboard-filter-query.dto.js';
import {
  DashboardSummaryResponseDto,
  OrderAnalyticsResponseDto,
  OutletAnalyticsResponseDto,
  PeriodComparisonResponseDto,
  RecentOrdersResponseDto,
  RevenueAnalyticsResponseDto,
  SalesAnalyticsResponseDto,
  TopProductsResponseDto,
} from './dto/dashboard-response.dto.js';
import { RecentOrdersQueryDto } from './dto/recent-orders-query.dto.js';
import { TopProductsQueryDto } from './dto/top-products-query.dto.js';

@ApiTags('Dashboard')
@ApiBearerAuth('access-token')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @Permissions('dashboard.view')
  @ResponseMessage('Dashboard summary retrieved successfully')
  @ApiOperation({
    summary: 'Get dashboard summary metrics, outlet counts, and period comparison',
  })
  @ApiOkResponse({ type: DashboardSummaryResponseDto })
  async getSummary(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<DashboardSummaryResponseDto> {
    return this.dashboardService.getSummary(query, actor, extractRequestMetadata(req));
  }

  @Get('sales')
  @Permissions('dashboard.view')
  @ResponseMessage('Sales analytics retrieved successfully')
  @ApiOperation({ summary: 'Get timezone-aware date-wise sales chart analytics' })
  @ApiOkResponse({ type: SalesAnalyticsResponseDto })
  async getSales(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<SalesAnalyticsResponseDto> {
    return this.dashboardService.getSalesAnalytics(query, actor, extractRequestMetadata(req));
  }

  @Get('orders')
  @Permissions('dashboard.view')
  @ResponseMessage('Order analytics retrieved successfully')
  @ApiOperation({ summary: 'Get order counts, status breakdown, and daily order average' })
  @ApiOkResponse({ type: OrderAnalyticsResponseDto })
  async getOrders(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderAnalyticsResponseDto> {
    return this.dashboardService.getOrderAnalytics(query, actor, extractRequestMetadata(req));
  }

  @Get('revenue')
  @Permissions('dashboard.view', 'billing.view')
  @ResponseMessage('Revenue analytics retrieved successfully')
  @ApiOperation({
    summary: 'Get gross/net revenue, discounts, taxes, refunds, and payment method breakdown',
  })
  @ApiOkResponse({ type: RevenueAnalyticsResponseDto })
  async getRevenue(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RevenueAnalyticsResponseDto> {
    return this.dashboardService.getRevenueAnalytics(query, actor, extractRequestMetadata(req));
  }

  @Get('outlets')
  @Permissions('dashboard.view')
  @ResponseMessage('Outlet analytics retrieved successfully')
  @ApiOperation({ summary: 'Get authorized outlet-wise sales and performance comparison' })
  @ApiOkResponse({ type: OutletAnalyticsResponseDto })
  async getOutlets(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletAnalyticsResponseDto> {
    return this.dashboardService.getOutletAnalytics(query, actor, extractRequestMetadata(req));
  }

  @Get('recent-orders')
  @Permissions('dashboard.view')
  @ResponseMessage('Recent orders retrieved successfully')
  @ApiOperation({
    summary: 'Get paginated recent orders filtered by authorized outlet, date, and status',
  })
  @ApiOkResponse({ type: RecentOrdersResponseDto })
  async getRecentOrders(
    @Query() query: RecentOrdersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RecentOrdersResponseDto> {
    return this.dashboardService.getRecentOrders(query, actor, extractRequestMetadata(req));
  }

  @Get('top-products')
  @Permissions('dashboard.view')
  @ResponseMessage('Top-selling products retrieved successfully')
  @ApiOperation({ summary: 'Get top-selling products by quantity sold and sales amount' })
  @ApiOkResponse({ type: TopProductsResponseDto })
  async getTopProducts(
    @Query() query: TopProductsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<TopProductsResponseDto> {
    return this.dashboardService.getTopProducts(query, actor, extractRequestMetadata(req));
  }

  @Get('comparison')
  @Permissions('dashboard.view')
  @ResponseMessage('Period comparison analytics retrieved successfully')
  @ApiOperation({ summary: 'Compare current period sales and orders against previous period' })
  @ApiOkResponse({ type: PeriodComparisonResponseDto })
  async getComparison(
    @Query() query: DashboardFilterQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PeriodComparisonResponseDto> {
    return this.dashboardService.getPeriodComparison(query, actor, extractRequestMetadata(req));
  }
}
