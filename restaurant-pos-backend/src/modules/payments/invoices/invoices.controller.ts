import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import {
  CancelInvoiceDto,
  IssueInvoiceDto,
  ListInvoicesQueryDto,
} from '../dto/invoice-operations.dto.js';
import { InvoiceResponseDto } from '../dto/payment-response.dto.js';
import type { PaginatedInvoicesResult } from '../interfaces/invoice.interface.js';
import { InvoicesService } from './invoices.service.js';

@ApiTags('Invoices')
@ApiBearerAuth('access-token')
@Controller()
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post('orders/:orderId/invoice')
  @Permissions('payments.collect')
  @ResponseMessage('Invoice generated successfully')
  @ApiOperation({ summary: 'Generate or retrieve issued invoice for a completed order' })
  @ApiBody({ type: IssueInvoiceDto, required: false })
  @ApiCreatedResponse({ type: InvoiceResponseDto })
  async issueInvoice(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @OptionalJsonBody(createGlobalValidationPipe({ validateCustomDecorators: true }))
    dto: IssueInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<InvoiceResponseDto> {
    return this.invoicesService.issueInvoice(
      orderId,
      dto ?? {},
      actor,
      extractRequestMetadata(req),
    );
  }

  @Get('invoices/:id')
  @Permissions('invoices.view')
  @ResponseMessage('Invoice retrieved successfully')
  @ApiOperation({ summary: 'Get invoice details with line items, tax snapshot, and payments' })
  @ApiOkResponse({ type: InvoiceResponseDto })
  async getInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<InvoiceResponseDto> {
    return this.invoicesService.getInvoiceById(id, actor);
  }

  @Get('invoices/:id/receipt')
  @Permissions('invoices.view')
  @ResponseMessage('Formatted receipt payload retrieved successfully')
  @ApiOperation({ summary: 'Render receipt payload for invoice using outlet ReceiptTemplate' })
  async getReceiptPayload(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.invoicesService.getReceiptPayload(id, actor);
  }

  @Post('invoices/:id/print')
  @HttpCode(HttpStatus.OK)
  @Permissions('invoices.view')
  @ResponseMessage('Invoice print recorded successfully')
  @ApiOperation({ summary: 'Record an invoice print event and increment printCount' })
  @ApiOkResponse({ type: InvoiceResponseDto })
  async recordPrint(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<InvoiceResponseDto> {
    return this.invoicesService.recordPrint(id, actor, extractRequestMetadata(req));
  }

  @Post('invoices/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @Permissions('invoices.cancel')
  @ResponseMessage('Invoice cancelled successfully')
  @ApiOperation({
    summary: 'Cancel an issued invoice with mandatory reason and credit note reference',
  })
  @ApiOkResponse({ type: InvoiceResponseDto })
  async cancelInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<InvoiceResponseDto> {
    return this.invoicesService.cancelInvoice(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/invoices')
  @Permissions('invoices.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet invoices retrieved successfully')
  @ApiOperation({ summary: 'List outlet invoices filtered by date and status' })
  @ApiOkResponse({ type: [InvoiceResponseDto] })
  async listOutletInvoices(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListInvoicesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<PaginatedInvoicesResult> {
    return this.invoicesService.listOutletInvoices(outletId, query, actor);
  }
}
