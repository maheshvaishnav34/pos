import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import {
  CollectPaymentDto,
  ListPaymentsQueryDto,
  VoidPaymentDto,
} from './dto/collect-payment.dto.js';
import { CollectPaymentResultDto, PaymentResponseDto } from './dto/payment-response.dto.js';
import type { PaginatedPaymentsResult, PaymentSummary } from './interfaces/payment.interface.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Payments')
@ApiBearerAuth('access-token')
@Controller()
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('orders/:orderId/payments')
  @Permissions('payments.collect')
  @ResponseMessage('Payment collected successfully')
  @ApiOperation({ summary: 'Collect single or multi-tender payment against an order' })
  @ApiCreatedResponse({ type: CollectPaymentResultDto })
  async collectPayment(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: CollectPaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<CollectPaymentResultDto> {
    return this.paymentsService.collectPayment(orderId, dto, actor, extractRequestMetadata(req));
  }

  @Get('orders/:orderId/payments')
  @Permissions('payments.view')
  @ResponseMessage('Order payments retrieved successfully')
  @ApiOperation({ summary: 'List payments collected against an order' })
  @ApiOkResponse({ type: [PaymentResponseDto] })
  async listOrderPayments(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaymentSummary> {
    return this.paymentsService.listOrderPayments(orderId, actor);
  }

  @Get('outlets/:outletId/payments')
  @Permissions('payments.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet payments retrieved successfully')
  @ApiOperation({ summary: 'List outlet payments filtered by date, method, and status' })
  @ApiOkResponse({ type: [PaymentResponseDto] })
  async listOutletPayments(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListPaymentsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedPaymentsResult> {
    return this.paymentsService.listOutletPayments(outletId, query, actor);
  }

  @Patch('payments/:id/void')
  @Permissions('payments.refund')
  @ResponseMessage('Payment voided successfully')
  @ApiOperation({ summary: 'Void a completed payment before any refund is issued' })
  @ApiOkResponse({ type: PaymentResponseDto })
  async voidPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidPaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PaymentResponseDto> {
    return this.paymentsService.voidPayment(id, dto, actor, extractRequestMetadata(req));
  }
}
