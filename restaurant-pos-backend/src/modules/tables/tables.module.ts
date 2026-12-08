import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { ReservationsController } from './reservations/reservations.controller.js';
import { ReservationsService } from './reservations/reservations.service.js';
import { TablesController } from './tables.controller.js';
import { TablesService } from './tables.service.js';

@Module({
  imports: [AuditModule, AuthorizationModule],
  controllers: [TablesController, ReservationsController],
  providers: [TablesService, ReservationsService],
  exports: [TablesService, ReservationsService],
})
export class TablesModule {}
