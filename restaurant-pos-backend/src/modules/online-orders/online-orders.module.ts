import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { OnlineOrdersController } from './online-orders.controller.js';
import { OnlineOrdersService } from './online-orders.service.js';

@Module({
  imports: [AuthorizationModule, AuditModule],
  controllers: [OnlineOrdersController],
  providers: [OnlineOrdersService],
  exports: [OnlineOrdersService],
})
export class OnlineOrdersModule {}
