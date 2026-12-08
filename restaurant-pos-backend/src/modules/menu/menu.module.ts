import { Module } from '@nestjs/common';
import { AvailabilityService } from './availability/availability.service.js';
import { DefaultInventoryAvailabilityProvider } from './availability/default-inventory-availability.provider.js';
import { CategoriesService } from './categories/categories.service.js';
import { ChannelsService } from './channels/channels.service.js';
import { CombosService } from './combos/combos.service.js';
import { MenuExportService } from './exports/menu-export.service.js';
import { MenuImportService } from './imports/menu-import.service.js';
import {
  INVENTORY_AVAILABILITY_PORT,
  TAX_CLASS_PROVIDER_PORT,
} from './interfaces/menu-extensions.interface.js';
import { FILE_STORAGE_PORT } from './interfaces/menu-storage.interface.js';
import { ItemsService } from './items/items.service.js';
import { LocalMenuFileStorageService } from './items/local-file-storage.service.js';
import { MenuContextService } from './menu-context.service.js';
import { MenuController } from './menu.controller.js';
import { MenuService } from './menu.service.js';
import { ModifiersService } from './modifiers/modifiers.service.js';
import { OutletMenusService } from './outlet-menus/outlet-menus.service.js';
import { DefaultTaxClassProvider } from './pricing/default-tax-class.provider.js';
import { PricingService } from './pricing/pricing.service.js';
import { SchedulesService } from './schedules/schedules.service.js';
import { VariantsService } from './variants/variants.service.js';
import { MenuPublishService } from './versioning/menu-publish.service.js';
import { VersioningService } from './versioning/versioning.service.js';

@Module({
  controllers: [MenuController],
  providers: [
    MenuContextService,
    MenuService,
    CategoriesService,
    ItemsService,
    VariantsService,
    ModifiersService,
    CombosService,
    ChannelsService,
    SchedulesService,
    PricingService,
    AvailabilityService,
    OutletMenusService,
    MenuImportService,
    MenuExportService,
    VersioningService,
    MenuPublishService,
    {
      provide: FILE_STORAGE_PORT,
      useClass: LocalMenuFileStorageService,
    },
    {
      provide: TAX_CLASS_PROVIDER_PORT,
      useClass: DefaultTaxClassProvider,
    },
    {
      provide: INVENTORY_AVAILABILITY_PORT,
      useClass: DefaultInventoryAvailabilityProvider,
    },
  ],
  exports: [
    MenuService,
    CategoriesService,
    ItemsService,
    VariantsService,
    ModifiersService,
    CombosService,
    ChannelsService,
    SchedulesService,
    PricingService,
    AvailabilityService,
    OutletMenusService,
    VersioningService,
    MenuPublishService,
  ],
})
export class MenuModule {}
