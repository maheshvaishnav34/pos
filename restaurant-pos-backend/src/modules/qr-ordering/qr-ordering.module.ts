import { Module } from '@nestjs/common';
import { AuthorizationModule } from '../authorization/authorization.module.js';
import { QrOrderingController } from './qr-ordering.controller.js';
import { QrOrderingService } from './qr-ordering.service.js';

@Module({
  imports: [AuthorizationModule],
  controllers: [QrOrderingController],
  providers: [QrOrderingService],
  exports: [QrOrderingService],
})
export class QrOrderingModule {}
