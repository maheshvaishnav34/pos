import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { OutletStatus } from '../../../generated/prisma/enums.js';
import type { PaginationMeta } from '../../businesses/interfaces/business.interface.js';
import type {
  DashboardDependencyStatus,
  ModuleDependencyState,
} from '../interfaces/analytics-source.interface.js';
import {
  DashboardPeriodPreset,
  type DashboardScopeType,
} from '../interfaces/dashboard-query.interface.js';

export class DashboardScopeMetadataDto {
  @ApiProperty({ enum: ['PLATFORM', 'BUSINESS', 'OUTLET'] })
  scopeType!: DashboardScopeType;

  @ApiProperty({ type: [String], format: 'uuid' })
  businessIds!: string[];

  @ApiProperty({ type: [String], format: 'uuid' })
  outletIds!: string[];

  @ApiProperty({ example: 'INR' })
  currency!: string;

  @ApiProperty({ example: 'Asia/Kolkata' })
  timezone!: string;
}

export class DashboardDateRangeDto {
  @ApiProperty({ enum: DashboardPeriodPreset })
  period!: DashboardPeriodPreset;

  @ApiProperty({ example: 'Asia/Kolkata' })
  timezone!: string;

  @ApiProperty({ example: '2026-11-27' })
  startLocalDate!: string;

  @ApiProperty({ example: '2026-11-27' })
  endLocalDate!: string;

  @ApiProperty({ example: 1 })
  dayCount!: number;

  @ApiProperty()
  startUtc!: Date;

  @ApiProperty()
  endUtc!: Date;
}

export class DashboardDependencyDto implements DashboardDependencyStatus {
  @ApiProperty({ enum: ['businesses', 'outlets', 'orders', 'payments', 'menu'] })
  module!: 'businesses' | 'outlets' | 'orders' | 'payments' | 'menu';

  @ApiProperty({ enum: ['READY', 'NOT_IMPLEMENTED'] })
  status!: ModuleDependencyState;

  @ApiProperty({ example: 'Step 5 (POS & Orders)' })
  requiredStep!: string;

  @ApiProperty()
  note!: string;
}

export class PeriodComparisonDto {
  @ApiProperty()
  isDataAvailable!: boolean;

  @ApiProperty()
  isGrowthReliable!: boolean;

  @ApiPropertyOptional({ nullable: true })
  reason!: string | null;

  @ApiProperty({ example: '2026-11-26' })
  previousStartLocalDate!: string;

  @ApiProperty({ example: '2026-11-26' })
  previousEndLocalDate!: string;

  @ApiPropertyOptional({ nullable: true, example: 25400.5 })
  currentPeriodSales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 21000.0 })
  previousPeriodSales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 20.95 })
  salesGrowthPercentage!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 42 })
  currentPeriodOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 35 })
  previousPeriodOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 20.0 })
  orderGrowthPercentage!: number | null;
}

export class DashboardSummaryMetricsDto {
  @ApiPropertyOptional({ nullable: true, example: 25400.5 })
  totalSales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 27000.0 })
  grossSales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 24200.5 })
  netSales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 42 })
  totalOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 38 })
  completedOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 3 })
  pendingOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 1 })
  cancelledOrders!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 636.86 })
  averageOrderValue!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 1200.0 })
  totalTaxCollected!: number | null;

  @ApiProperty({ example: 4 })
  activeOutlets!: number;

  @ApiProperty({ example: 5 })
  totalOutlets!: number;
}

export class DashboardSummaryResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: DashboardSummaryMetricsDto })
  metrics!: DashboardSummaryMetricsDto;

  @ApiProperty({ type: PeriodComparisonDto })
  periodComparison!: PeriodComparisonDto;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class SalesDataPointDto {
  @ApiProperty({ example: '2026-11-27' })
  date!: string;

  @ApiPropertyOptional({ nullable: true, example: 12500.0 })
  sales!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 18 })
  orderCount!: number | null;

  @ApiPropertyOptional({ nullable: true, example: 694.44 })
  averageOrderValue!: number | null;
}

export class SalesAnalyticsResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiPropertyOptional({ nullable: true })
  totalSales!: number | null;

  @ApiPropertyOptional({ nullable: true })
  numberOfOrders!: number | null;

  @ApiPropertyOptional({ nullable: true })
  averageOrderValue!: number | null;

  @ApiProperty({ type: [SalesDataPointDto] })
  series!: SalesDataPointDto[];

  @ApiProperty({ type: PeriodComparisonDto })
  periodComparison!: PeriodComparisonDto;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class OrderStatusBreakdownItemDto {
  @ApiProperty({ example: 'COMPLETED' })
  status!: string;

  @ApiProperty({ example: 38 })
  count!: number;

  @ApiProperty({ example: 90.48 })
  percentage!: number;
}

export class OrderAnalyticsResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiPropertyOptional({ nullable: true })
  totalOrders!: number | null;

  @ApiPropertyOptional({ nullable: true })
  completedOrders!: number | null;

  @ApiPropertyOptional({ nullable: true })
  pendingOrders!: number | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledOrders!: number | null;

  @ApiPropertyOptional({ nullable: true })
  averageOrdersPerDay!: number | null;

  @ApiProperty({ type: [OrderStatusBreakdownItemDto] })
  statusBreakdown!: OrderStatusBreakdownItemDto[];

  @ApiProperty({ type: PeriodComparisonDto })
  periodComparison!: PeriodComparisonDto;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class PaymentMethodBreakdownDto {
  @ApiProperty({ example: 'UPI' })
  method!: string;

  @ApiProperty({ example: 15000.0 })
  amount!: number;

  @ApiProperty({ example: 25 })
  transactionCount!: number;

  @ApiProperty({ example: 60.0 })
  sharePercentage!: number;
}

export class RevenueMetricsDto {
  @ApiPropertyOptional({ nullable: true })
  grossSales!: number | null;

  @ApiPropertyOptional({ nullable: true })
  discounts!: number | null;

  @ApiPropertyOptional({ nullable: true })
  taxes!: number | null;

  @ApiPropertyOptional({ nullable: true })
  refunds!: number | null;

  @ApiPropertyOptional({ nullable: true })
  netSales!: number | null;

  @ApiProperty({ type: [PaymentMethodBreakdownDto] })
  paymentMethodBreakdown!: PaymentMethodBreakdownDto[];
}

export class RevenueAnalyticsResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: RevenueMetricsDto })
  metrics!: RevenueMetricsDto;

  @ApiProperty({ type: Object })
  formulas!: Record<string, string>;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class OutletPerformanceItemDto {
  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty()
  outletName!: string;

  @ApiProperty()
  outletCode!: string;

  @ApiProperty()
  status!: OutletStatus;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiProperty()
  timezone!: string;

  @ApiPropertyOptional({ nullable: true })
  sales!: number | null;

  @ApiPropertyOptional({ nullable: true })
  ordersCount!: number | null;

  @ApiPropertyOptional({ nullable: true })
  averageOrderValue!: number | null;

  @ApiPropertyOptional({ nullable: true })
  salesSharePercentage!: number | null;
}

export class OutletAnalyticsResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: [OutletPerformanceItemDto] })
  outlets!: OutletPerformanceItemDto[];

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class RecentOrderItemDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  orderNumber!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty()
  outletName!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  totalAmount!: number;

  @ApiProperty()
  taxAmount!: number;

  @ApiProperty()
  discountAmount!: number;

  @ApiPropertyOptional({ nullable: true })
  paymentStatus!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class RecentOrdersResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: [RecentOrderItemDto] })
  items!: RecentOrderItemDto[];

  @ApiProperty()
  meta!: PaginationMeta;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class TopProductItemDto {
  @ApiProperty()
  rank!: number;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty()
  productName!: string;

  @ApiPropertyOptional({ nullable: true })
  categoryName!: string | null;

  @ApiProperty()
  quantitySold!: number;

  @ApiProperty()
  salesAmount!: number;

  @ApiProperty()
  salesSharePercentage!: number;
}

export class TopProductsResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: [TopProductItemDto] })
  products!: TopProductItemDto[];

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}

export class PeriodComparisonResponseDto {
  @ApiProperty({ type: DashboardScopeMetadataDto })
  scope!: DashboardScopeMetadataDto;

  @ApiProperty({ type: DashboardDateRangeDto })
  dateRange!: DashboardDateRangeDto;

  @ApiProperty({ type: PeriodComparisonDto })
  comparison!: PeriodComparisonDto;

  @ApiProperty({ type: [DashboardDependencyDto] })
  dependencies!: DashboardDependencyDto[];
}
