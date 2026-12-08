import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import { ORDER_EVENT_PUBLISHER_PORT } from './interfaces/order-events.interface.js';
import { KotController } from './kot/kot.controller.js';
import { KotService } from './kot/kot.service.js';
import { OrdersController } from './orders.controller.js';
import { OrderOperationsService } from './order-operations.service.js';
import { OrdersService } from './orders.service.js';
import { DiscountEngineService } from './pricing/discount-engine.service.js';
import { TaxEngineService } from './pricing/tax-engine.service.js';
import { EventEmitterOrderEventPublisher } from './providers/event-emitter-order-event-publisher.provider.js';

@Module({
  imports: [MenuModule, InventoryModule, CustomersModule, ReportsModule],
  controllers: [OrdersController, KotController],
  providers: [
    TaxEngineService,
    DiscountEngineService,
    OrdersService,
    OrderOperationsService,
    KotService,
    EventEmitterOrderEventPublisher,
    {
      provide: ORDER_EVENT_PUBLISHER_PORT,
      useExisting: EventEmitterOrderEventPublisher,
    },
  ],
  exports: [OrdersService, KotService, TaxEngineService, DiscountEngineService],
})
export class OrdersModule {}
