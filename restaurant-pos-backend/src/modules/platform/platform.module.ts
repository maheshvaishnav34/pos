import { Module } from '@nestjs/common';
import { ConsolidatedModule } from '../consolidated/consolidated.module.js';
import { SubscriptionsController } from './subscriptions/subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions/subscriptions.service.js';
import { TenantsController } from './tenants/tenants.controller.js';
import { TenantsService } from './tenants/tenants.service.js';

@Module({
  imports: [ConsolidatedModule],
  controllers: [TenantsController, SubscriptionsController],
  providers: [TenantsService, SubscriptionsService],
  exports: [TenantsService, SubscriptionsService],
})
export class PlatformModule {}
