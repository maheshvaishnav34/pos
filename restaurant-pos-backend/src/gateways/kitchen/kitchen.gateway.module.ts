import { Module } from '@nestjs/common';
import { KitchenModule } from '../../modules/kitchen/kitchen.module.js';
import { KitchenGateway } from './kitchen.gateway.js';
import { KitchenGatewayService } from './kitchen.gateway.service.js';

@Module({
  imports: [KitchenModule],
  providers: [KitchenGatewayService, KitchenGateway],
  exports: [KitchenGatewayService, KitchenGateway],
})
export class KitchenGatewayModule {}
