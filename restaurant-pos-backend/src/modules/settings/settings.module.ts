import { Module } from '@nestjs/common';
import { DevicesController } from './devices/devices.controller.js';
import { DevicesService } from './devices/devices.service.js';
import { IntegrationsController } from './integrations/integrations.controller.js';
import { IntegrationsService } from './integrations/integrations.service.js';
import { WebhookLogService } from './integrations/webhook-log.service.js';
import { PosConfigController } from './pos/pos-config.controller.js';
import { PosConfigService } from './pos/pos-config.service.js';
import { ReceiptTemplateController } from './receipt/receipt-template.controller.js';
import { ReceiptTemplateService } from './receipt/receipt-template.service.js';
import { TaxConfigController } from './tax/tax-config.controller.js';
import { TaxConfigService } from './tax/tax-config.service.js';

@Module({
  controllers: [
    PosConfigController,
    ReceiptTemplateController,
    TaxConfigController,
    DevicesController,
    IntegrationsController,
  ],
  providers: [
    PosConfigService,
    ReceiptTemplateService,
    TaxConfigService,
    DevicesService,
    WebhookLogService,
    IntegrationsService,
  ],
  exports: [
    PosConfigService,
    ReceiptTemplateService,
    TaxConfigService,
    DevicesService,
    WebhookLogService,
    IntegrationsService,
  ],
})
export class SettingsModule {}
