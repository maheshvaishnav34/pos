import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type {
  CancelPurchaseOrderDto,
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQueryDto,
  UpdatePurchaseOrderDto,
} from '../dto/purchase-order.dto.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

@Controller('outlets/:outletId/purchase-orders')
export class OutletPurchaseOrdersController {
  constructor(private readonly poService: PurchaseOrdersService) {}

  @Post()
  @Permissions('purchase_orders.manage')
  create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.poService.create(outletId, dto, actor);
  }

  @Get()
  @Permissions('purchase_orders.view')
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListPurchaseOrdersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.poService.findAll(outletId, query, actor);
  }

  @Get(':id')
  @Permissions('purchase_orders.view')
  findOne(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.poService.findOne(outletId, id, actor);
  }

  @Patch(':id')
  @Permissions('purchase_orders.manage')
  update(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.poService.update(outletId, id, dto, actor);
  }
}

@Controller('purchase-orders')
export class PurchaseOrderActionsController {
  constructor(private readonly poService: PurchaseOrdersService) {}

  @Patch(':id/submit')
  @Permissions('purchase_orders.manage')
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.poService.submit(id, actor);
  }

  @Patch(':id/approve')
  @Permissions('purchase_orders.approve')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.poService.approve(id, actor);
  }

  @Patch(':id/cancel')
  @Permissions('purchase_orders.manage')
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelPurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.poService.cancel(id, dto, actor);
  }
}
