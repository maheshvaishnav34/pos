import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module.js';
import { InvoicesController } from './invoices/invoices.controller.js';
import { InvoicesService } from './invoices/invoices.service.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { RefundsController } from './refunds/refunds.controller.js';
import { RefundsService } from './refunds/refunds.service.js';
import { ShiftsController } from './shifts/shifts.controller.js';
import { ShiftsService } from './shifts/shifts.service.js';

@Module({
  imports: [CustomersModule],
  controllers: [PaymentsController, InvoicesController, RefundsController, ShiftsController],
  providers: [PaymentsService, InvoicesService, RefundsService, ShiftsService],
  exports: [PaymentsService, InvoicesService, RefundsService, ShiftsService],
})
export class PaymentsModule {}
