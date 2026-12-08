import { type ExecutionContext, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard.js';
import { PermissionsGuard } from './common/guards/permissions.guard.js';
import { TenantAccessGuard } from './common/guards/tenant-access.guard.js';
import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor.js';
import { RequestLoggerMiddleware } from './common/middleware/request-logger.middleware.js';
import { appConfig } from './config/app.config.js';
import { authConfig } from './config/auth.config.js';
import { databaseConfig } from './config/database.config.js';
import { validateEnv } from './config/env.validation.js';
import { redisConfig } from './config/redis.config.js';
import { PrismaModule } from './database/prisma.module.js';
import { KitchenGatewayModule } from './gateways/kitchen/kitchen.gateway.module.js';
import { HealthModule } from './health/health.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { AuthorizationModule } from './modules/authorization/authorization.module.js';
import { BusinessesModule } from './modules/businesses/businesses.module.js';
import { ConsolidatedModule } from './modules/consolidated/consolidated.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { ExpensesModule } from './modules/expenses/expenses.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { KitchenModule } from './modules/kitchen/kitchen.module.js';
import { MenuModule } from './modules/menu/menu.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { OnlineOrdersModule } from './modules/online-orders/online-orders.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { OutletsModule } from './modules/outlets/outlets.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { PermissionsModule } from './modules/permissions/permissions.module.js';
import { PlatformModule } from './modules/platform/platform.module.js';
import { QrOrderingModule } from './modules/qr-ordering/qr-ordering.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { RolesModule } from './modules/roles/roles.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { StaffModule } from './modules/staff/staff.module.js';
import { TablesModule } from './modules/tables/tables.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      envFilePath: ['.env.local', '.env'],
      load: [appConfig, authConfig, databaseConfig, redisConfig],
      validate: validateEnv,
    }),
    EventEmitterModule.forRoot({
      wildcard: true,
    }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [authConfig.KEY],
      useFactory: (cfg: ConfigType<typeof authConfig>) => [
        {
          name: 'default',
          ttl: cfg.throttleTtlMs,
          limit: (context: ExecutionContext) => {
            const req = context
              .switchToHttp()
              .getRequest<{ headers?: { authorization?: string } }>();
            const authHeader = req?.headers?.authorization;
            const isAuthenticated =
              typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ');
            return isAuthenticated ? (cfg.authenticatedThrottleLimit ?? 300) : cfg.throttleLimit;
          },
        },
      ],
    }),
    PrismaModule,
    AuditModule,
    AuthorizationModule,
    HealthModule,
    AuthModule,
    UsersModule,
    BusinessesModule,
    OutletsModule,
    DashboardModule,
    MenuModule,
    TablesModule,
    OrdersModule,
    OnlineOrdersModule,
    QrOrderingModule,
    PaymentsModule,
    InventoryModule,
    ExpensesModule,
    CustomersModule,
    ReportsModule,
    StaffModule,
    SettingsModule,
    NotificationsModule,
    ConsolidatedModule,
    PlatformModule,
    JobsModule,
    KitchenModule,
    KitchenGatewayModule,
    RolesModule,
    PermissionsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformResponseInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: PermissionsGuard,
    },
    {
      provide: APP_GUARD,
      useClass: TenantAccessGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestLoggerMiddleware).forRoutes('{*path}');
  }
}
