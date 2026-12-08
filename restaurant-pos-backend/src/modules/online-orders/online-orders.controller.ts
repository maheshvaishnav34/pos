import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope, RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import {
  AcceptOnlineOrderDto,
  CreateAggregatorPayoutDto,
  ListOnlineOrdersQueryDto,
  ReconciliationQueryDto,
  RejectOnlineOrderDto,
  UpdateDeliveryStatusDto,
} from './dto/online-orders.dto.js';
import { OnlineOrdersService } from './online-orders.service.js';

@ApiTags('Online Orders & Aggregator Reconciliation')
@ApiBearerAuth('access-token')
@Controller()
export class OnlineOrdersController {
  constructor(private readonly onlineOrdersService: OnlineOrdersService) {}

  @Get('outlets/:outletId/online-orders')
  @Permissions('online_orders.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Online orders retrieved successfully')
  @ApiOperation({ summary: 'List unified online & aggregator orders for an outlet' })
  listOnlineOrders(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListOnlineOrdersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.onlineOrdersService.listOnlineOrders(outletId, query, actor);
  }

  @Patch('online-orders/:orderId/accept')
  @Permissions('online_orders.manage')
  @ResponseMessage('Online order accepted')
  @ApiOperation({ summary: 'Accept online order, set prep time, and compute commission/net value' })
  acceptOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: AcceptOnlineOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.onlineOrdersService.acceptOnlineOrder(
      orderId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('online-orders/:orderId/reject')
  @Permissions('online_orders.manage')
  @ResponseMessage('Online order rejected')
  @ApiOperation({ summary: 'Reject online order with audit reason' })
  rejectOrder(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RejectOnlineOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.onlineOrdersService.rejectOnlineOrder(
      orderId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('online-orders/:orderId/delivery-status')
  @Permissions('online_orders.manage')
  @ResponseMessage('Delivery status updated')
  @ApiOperation({ summary: 'Update online order delivery progression' })
  updateDeliveryStatus(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: UpdateDeliveryStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.onlineOrdersService.updateDeliveryStatus(orderId, dto, actor);
  }

  @Get('businesses/:businessId/online-orders/reconciliation')
  @Permissions('online_orders.reconcile')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Aggregator reconciliation retrieved successfully')
  @ApiOperation({ summary: 'Get platform-wise commission and net receivable reconciliation' })
  getReconciliation(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ReconciliationQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.onlineOrdersService.getReconciliation(businessId, query, actor);
  }

  @Post('businesses/:businessId/online-orders/payouts')
  @Permissions('online_orders.reconcile')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Aggregator payout recorded successfully')
  @ApiOperation({ summary: 'Record aggregator payout settlement batch' })
  createPayout(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateAggregatorPayoutDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.onlineOrdersService.createPayout(
      businessId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }
}
