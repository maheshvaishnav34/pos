import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { CreateQrOrderDto } from './dto/qr-ordering.dto.js';
import { QrOrderingService } from './qr-ordering.service.js';

@ApiTags('QR Self-Ordering & Digital Receipts')
@Controller()
export class QrOrderingController {
  constructor(private readonly qrOrderingService: QrOrderingService) {}

  @Public()
  @Get('public/qr/:outletCode/:tableCode/menu')
  @ResponseMessage('QR menu retrieved successfully')
  @ApiOperation({ summary: 'Public guest QR menu for an outlet table' })
  getPublicMenu(
    @Param('outletCode') outletCode: string,
    @Param('tableCode') tableCode: string,
  ) {
    return this.qrOrderingService.getPublicQrMenu(outletCode, tableCode);
  }

  @Public()
  @Post('public/qr/:outletCode/:tableCode/orders')
  @ResponseMessage('QR order placed successfully')
  @ApiOperation({ summary: 'Place a self-service QR table order' })
  placePublicOrder(
    @Param('outletCode') outletCode: string,
    @Param('tableCode') tableCode: string,
    @Body() dto: CreateQrOrderDto,
  ) {
    return this.qrOrderingService.createPublicQrOrder(outletCode, tableCode, dto);
  }

  @Public()
  @Get('public/qr/orders/:orderNumber/status')
  @ResponseMessage('Order status retrieved')
  @ApiOperation({ summary: 'Track live guest QR order & KOT status' })
  trackPublicOrder(@Param('orderNumber') orderNumber: string) {
    return this.qrOrderingService.getPublicOrderStatus(orderNumber);
  }

  @Public()
  @Get('public/receipts/:invoiceId')
  @ResponseMessage('Digital receipt retrieved')
  @ApiOperation({ summary: 'View public digital e-receipt for an invoice' })
  getPublicReceipt(@Param('invoiceId', ParseUUIDPipe) invoiceId: string) {
    return this.qrOrderingService.getPublicDigitalReceipt(invoiceId);
  }

  @ApiBearerAuth('access-token')
  @Get('outlets/:outletId/tables/:tableId/qr-payload')
  @Permissions('tables.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table QR payload generated')
  @ApiOperation({ summary: 'Get table QR ordering URL payload for printing' })
  getTableQrPayload(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('tableId', ParseUUIDPipe) tableId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.qrOrderingService.getTableQrPayload(outletId, tableId, actor);
  }
}
