import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import {
  MENU_ANALYTICS_PORT,
  ORDER_ANALYTICS_PORT,
  PAYMENT_ANALYTICS_PORT,
} from './interfaces/analytics-source.interface.js';
import { DASHBOARD_CACHE_PORT } from './interfaces/dashboard-cache.interface.js';
import { DashboardCacheService } from './services/dashboard-cache.service.js';
import { DashboardScopeService } from './services/dashboard-scope.service.js';
import {
  DefaultMenuAnalyticsSource,
  DefaultOrderAnalyticsSource,
  DefaultPaymentAnalyticsSource,
} from './services/default-analytics-sources.service.js';
import { TimezoneDateRangeService } from './services/timezone-date-range.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [DashboardController],
  providers: [
    DashboardScopeService,
    TimezoneDateRangeService,
    DashboardCacheService,
    {
      provide: DASHBOARD_CACHE_PORT,
      useExisting: DashboardCacheService,
    },
    DefaultOrderAnalyticsSource,
    DefaultPaymentAnalyticsSource,
    DefaultMenuAnalyticsSource,
    {
      provide: ORDER_ANALYTICS_PORT,
      useExisting: DefaultOrderAnalyticsSource,
    },
    {
      provide: PAYMENT_ANALYTICS_PORT,
      useExisting: DefaultPaymentAnalyticsSource,
    },
    {
      provide: MENU_ANALYTICS_PORT,
      useExisting: DefaultMenuAnalyticsSource,
    },
    DashboardService,
  ],
  exports: [DashboardService, DashboardCacheService, DASHBOARD_CACHE_PORT],
})
export class DashboardModule {}
