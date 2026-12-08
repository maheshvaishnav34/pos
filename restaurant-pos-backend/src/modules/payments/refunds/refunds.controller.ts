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
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { OptionalJsonBody } from '../../../common/decorators/optional-body.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { createGlobalValidationPipe } from '../../../common/pipes/validation.pipe.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { ApproveRefundDto } from '../dto/approve-refund.dto.js';
import { RefundResponseDto } from '../dto/payment-response.dto.js';
import { ListRefundsQueryDto, RefundRequestDto } from '../dto/refund-request.dto.js';
import type { PaginatedRefundsResult } from '../interfaces/payment.interface.js';
import { RefundsService } from './refunds.service.js';

@ApiTags('Refunds')
@ApiBearerAuth('access-token')
@Controller()
export class RefundsController {
  constructor(private readonly refundsService: RefundsService) {}

  @Post('payments/:paymentId/refunds')
  @Permissions('payments.refund')
  @ResponseMessage('Refund requested successfully')
  @ApiOperation({ summary: 'Create a refund request against a completed payment' })
  @ApiCreatedResponse({ type: RefundResponseDto })
  async requestRefund(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: RefundRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RefundResponseDto> {
    return this.refundsService.requestRefund(paymentId, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/refunds')
  @Permissions('payments.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet refunds retrieved successfully')
  @ApiOperation({ summary: 'List refund requests for an outlet' })
  @ApiOkResponse({ type: [RefundResponseDto] })
  async listOutletRefunds(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListRefundsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedRefundsResult> {
    return this.refundsService.listOutletRefunds(outletId, query, actor);
  }

  @Patch('refunds/:id/approve')
  @Permissions('payments.refund.approve')
  @ResponseMessage('Refund approved successfully')
  @ApiOperation({ summary: 'Approve a pending refund request and update payment status' })
  @ApiBody({ type: ApproveRefundDto, required: false })
  @ApiOkResponse({ type: RefundResponseDto })
  async approveRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: ApproveRefundDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RefundResponseDto> {
    return this.refundsService.approveRefund(id, dto ?? {}, actor, extractRequestMetadata(req));
  }

  @Patch('refunds/:id/reject')
  @Permissions('payments.refund.approve')
  @ResponseMessage('Refund rejected successfully')
  @ApiOperation({ summary: 'Reject a pending refund request' })
  @ApiBody({ type: ApproveRefundDto, required: false })
  @ApiOkResponse({ type: RefundResponseDto })
  async rejectRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: ApproveRefundDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RefundResponseDto> {
    return this.refundsService.rejectRefund(id, dto ?? {}, actor, extractRequestMetadata(req));
  }

  @Patch('refunds/:id/complete')
  @Permissions('payments.refund.approve')
  @ResponseMessage('Refund marked completed successfully')
  @ApiOperation({ summary: 'Mark an approved refund request as completed' })
  @ApiBody({ type: ApproveRefundDto, required: false })
  @ApiOkResponse({ type: RefundResponseDto })
  async completeRefund(
    @Param('id', ParseUUIDPipe) id: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: ApproveRefundDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<RefundResponseDto> {
    return this.refundsService.completeRefund(id, dto ?? {}, actor, extractRequestMetadata(req));
  }
}
