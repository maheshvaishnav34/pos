import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OptionalJsonBody } from '../../common/decorators/optional-body.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { createGlobalValidationPipe } from '../../common/pipes/validation.pipe.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { AddOrderItemDto } from './dto/add-order-item.dto.js';
import { ApplyDiscountDto } from './dto/apply-discount.dto.js';
import { CancelOrderDto, CompleteOrderDto, VoidOrderDto } from './dto/cancel-order.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { OrderResponseDto } from './dto/order-response.dto.js';
import { UpdateOrderItemDto } from './dto/update-order-item.dto.js';
import { ListOrdersQueryDto, UpdateOrderDto } from './dto/update-order.dto.js';
import type { PaginatedOrdersResult } from './interfaces/order.interface.js';
import {
  MergeOrdersDto,
  SplitOrderDto,
  SyncOfflineOrdersDto,
  TransferTableDto,
} from './dto/order-operations.dto.js';
import { OrderOperationsService } from './order-operations.service.js';
import { OrdersService } from './orders.service.js';

@ApiTags('POS Orders')
@ApiBearerAuth('access-token')
@Controller()
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly orderOperationsService: OrderOperationsService,
  ) {}

  @Post('outlets/:outletId/orders')
  @Permissions('orders.create')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order created successfully')
  @ApiOperation({ summary: 'Create a new POS order (opens in DRAFT)' })
  @ApiCreatedResponse({ type: OrderResponseDto })
  async createOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.createOrder(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/orders')
  @Permissions('orders.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Orders retrieved successfully')
  @ApiOperation({ summary: 'List outlet orders with filters and pagination' })
  @ApiOkResponse({ type: [OrderResponseDto] })
  async listOrders(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListOrdersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedOrdersResult> {
    return this.ordersService.listOrders(outletId, query, actor);
  }

  @Get('outlets/:outletId/orders/:id')
  @Permissions('orders.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order retrieved successfully')
  @ApiOperation({ summary: 'Get detailed order with items, modifiers, taxes, discounts, and KOTs' })
  @ApiOkResponse({ type: OrderResponseDto })
  async getOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<OrderResponseDto> {
    return this.ordersService.getOrderById(outletId, id, actor);
  }

  @Patch('outlets/:outletId/orders/:id')
  @Permissions('orders.update')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order updated successfully')
  @ApiOperation({ summary: 'Update order metadata (guest details, table, notes, captain)' })
  @ApiOkResponse({ type: OrderResponseDto })
  async updateOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.updateOrder(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:outletId/orders/:id/confirm')
  @Permissions('orders.update')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order confirmed successfully')
  @ApiOperation({ summary: 'Confirm a DRAFT order (DRAFT -> CONFIRMED)' })
  @ApiOkResponse({ type: OrderResponseDto })
  async confirmOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.confirmOrder(outletId, id, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:outletId/orders/:id/serve')
  @Permissions('orders.update')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order marked served successfully')
  @ApiOperation({ summary: 'Mark READY order as SERVED (READY -> SERVED)' })
  @ApiOkResponse({ type: OrderResponseDto })
  async serveOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.serveOrder(outletId, id, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:outletId/orders/:id/complete')
  @Permissions('orders.update')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order completed successfully')
  @ApiOperation({ summary: 'Complete a SERVED order (SERVED -> COMPLETED)' })
  @ApiBody({ type: CompleteOrderDto, required: false })
  @ApiOkResponse({ type: OrderResponseDto })
  async completeOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: CompleteOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.completeOrder(
      outletId,
      id,
      dto ?? {},
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('outlets/:outletId/orders/:id/cancel')
  @Permissions('orders.cancel')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order cancelled successfully')
  @ApiOperation({ summary: 'Cancel an active order with mandatory reason' })
  @ApiOkResponse({ type: OrderResponseDto })
  async cancelOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.cancelOrder(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('outlets/:outletId/orders/:id/void')
  @Permissions('orders.void')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Order voided successfully')
  @ApiOperation({ summary: 'Void an order with mandatory reason and audit log entry' })
  @ApiOkResponse({ type: OrderResponseDto })
  async voidOrder(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.voidOrder(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Post('orders/:orderId/items')
  @Permissions('orders.update')
  @ResponseMessage('Item added to order successfully')
  @ApiOperation({ summary: 'Add menu item and modifiers with price snapshot to order' })
  @ApiCreatedResponse({ type: OrderResponseDto })
  async addOrderItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: AddOrderItemDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.addOrderItem(orderId, dto, actor, extractRequestMetadata(req));
  }

  @Patch('orders/:orderId/items/:itemId')
  @Permissions('orders.update')
  @ResponseMessage('Order item updated successfully')
  @ApiOperation({ summary: 'Update PENDING order item quantity, notes, or modifiers' })
  @ApiOkResponse({ type: OrderResponseDto })
  async updateOrderItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: UpdateOrderItemDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.updateOrderItem(
      orderId,
      itemId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete('orders/:orderId/items/:itemId')
  @HttpCode(HttpStatus.OK)
  @Permissions('orders.update')
  @ResponseMessage('Order item removed successfully')
  @ApiOperation({ summary: 'Remove PENDING order item before it is sent to kitchen' })
  @ApiOkResponse({ type: OrderResponseDto })
  async removeOrderItem(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.removeOrderItem(orderId, itemId, actor, extractRequestMetadata(req));
  }

  @Post('orders/:orderId/discounts')
  @Permissions('orders.apply_discount')
  @ResponseMessage('Discount applied to order successfully')
  @ApiOperation({ summary: 'Apply item or order-level discount with role-limit enforcement' })
  @ApiCreatedResponse({ type: OrderResponseDto })
  async applyDiscount(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: ApplyDiscountDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.applyDiscount(orderId, dto, actor, extractRequestMetadata(req));
  }

  @Delete('orders/:orderId/discounts/:discountId')
  @HttpCode(HttpStatus.OK)
  @Permissions('orders.apply_discount')
  @ResponseMessage('Discount removed from order successfully')
  @ApiOperation({ summary: 'Remove discount from order and recalculate taxes/totals' })
  @ApiOkResponse({ type: OrderResponseDto })
  async removeDiscount(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Param('discountId', ParseUUIDPipe) discountId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OrderResponseDto> {
    return this.ordersService.removeDiscount(
      orderId,
      discountId,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Post('orders/:orderId/split')
  @Permissions('orders.update')
  @ResponseMessage('Order split successfully')
  @ApiOperation({ summary: 'Split an open order by items or amount into a child order' })
  async splitOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SplitOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.orderOperationsService.splitOrder(
      orderId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Post('orders/merge')
  @Permissions('orders.update')
  @ResponseMessage('Orders merged successfully')
  @ApiOperation({ summary: 'Merge multiple open table orders into one target order' })
  async mergeOrders(
    @Body() dto: MergeOrdersDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.orderOperationsService.mergeOrders(dto, actor, extractRequestMetadata(req));
  }

  @Patch('orders/:orderId/transfer-table')
  @Permissions('orders.update')
  @ResponseMessage('Order transferred to new table')
  @ApiOperation({ summary: 'Transfer an open dine-in order to another table' })
  async transferTable(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: TransferTableDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.orderOperationsService.transferTable(
      orderId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Post('orders/:orderId/hold')
  @Permissions('orders.update')
  @ResponseMessage('Order placed on hold')
  @ApiOperation({ summary: 'Hold an open order for later resumption' })
  async holdOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orderOperationsService.toggleHoldOrder(orderId, true, actor);
  }

  @Post('orders/:orderId/resume')
  @Permissions('orders.update')
  @ResponseMessage('Held order resumed')
  @ApiOperation({ summary: 'Resume a held order' })
  async resumeOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orderOperationsService.toggleHoldOrder(orderId, false, actor);
  }

  @Post('outlets/:outletId/orders/sync-offline')
  @Permissions('orders.create')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Offline orders synchronized')
  @ApiOperation({ summary: 'Idempotent batch synchronization for offline POS orders' })
  async syncOfflineOrders(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: SyncOfflineOrdersDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.orderOperationsService.syncOfflineOrders(outletId, dto, actor);
  }
}
