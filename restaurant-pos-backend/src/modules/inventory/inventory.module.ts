import { Module } from '@nestjs/common';
import { CentralKitchenController } from './central-kitchen/central-kitchen.controller.js';
import { CentralKitchenService } from './central-kitchen/central-kitchen.service.js';
import { GrnActionsController, OutletGrnController } from './grn/grn.controller.js';
import { GrnService } from './grn/grn.service.js';
import { IngredientsController } from './ingredients/ingredients.controller.js';
import { IngredientsService } from './ingredients/ingredients.service.js';
import {
  OutletPurchaseOrdersController,
  PurchaseOrderActionsController,
} from './purchase-orders/purchase-orders.controller.js';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service.js';
import { RecipesController } from './recipes/recipes.controller.js';
import { RecipesService } from './recipes/recipes.service.js';
import { StockAlertsController, StockController } from './stock/stock.controller.js';
import { StockDeductionService } from './stock/stock-deduction.service.js';
import { StockService } from './stock/stock.service.js';
import { SubRecipesController } from './sub-recipes/sub-recipes.controller.js';
import { SubRecipesService } from './sub-recipes/sub-recipes.service.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersService } from './suppliers/suppliers.service.js';

@Module({
  controllers: [
    IngredientsController,
    RecipesController,
    StockController,
    StockAlertsController,
    SuppliersController,
    OutletPurchaseOrdersController,
    PurchaseOrderActionsController,
    OutletGrnController,
    GrnActionsController,
    CentralKitchenController,
    SubRecipesController,
  ],
  providers: [
    IngredientsService,
    RecipesService,
    StockService,
    StockDeductionService,
    SuppliersService,
    PurchaseOrdersService,
    GrnService,
    CentralKitchenService,
    SubRecipesService,
  ],
  exports: [
    IngredientsService,
    RecipesService,
    StockService,
    StockDeductionService,
    SuppliersService,
    PurchaseOrdersService,
    GrnService,
    CentralKitchenService,
    SubRecipesService,
  ],
})
export class InventoryModule {}
