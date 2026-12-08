import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import {
  CreateStockRequestDto,
  ListStockRequestsQueryDto,
  ProcessStockRequestDto,
} from './central-kitchen.dto.js';
import { CentralKitchenService } from './central-kitchen.service.js';

@ApiTags('Central Kitchen & Stock Requests')
@ApiBearerAuth('access-token')
@Controller()
export class CentralKitchenController {
  constructor(private readonly centralKitchenService: CentralKitchenService) {}

  @Get('outlets/:outletId/stock-requests')
  @Permissions('stock_requests.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Stock requests retrieved successfully')
  @ApiOperation({ summary: 'List incoming or outgoing central kitchen stock requests' })
  listStockRequests(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListStockRequestsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.centralKitchenService.listStockRequests(outletId, query, actor);
  }

  @Post('outlets/:outletId/stock-requests')
  @Permissions('stock_requests.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Stock request submitted')
  @ApiOperation({ summary: 'Submit a stock request from an outlet to a central kitchen' })
  createStockRequest(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateStockRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.centralKitchenService.createStockRequest(outletId, dto, actor);
  }

  @Patch('stock-requests/:id/approve')
  @Permissions('stock_requests.approve')
  @ResponseMessage('Stock request approved')
  @ApiOperation({ summary: 'Approve requested stock quantities' })
  approveStockRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessStockRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.centralKitchenService.approveStockRequest(id, dto, actor);
  }

  @Patch('stock-requests/:id/dispatch')
  @Permissions('central_kitchen.manage')
  @ResponseMessage('Stock request dispatched from central kitchen')
  @ApiOperation({ summary: 'Dispatch approved stock from central kitchen' })
  dispatchStockRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessStockRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.centralKitchenService.dispatchStockRequest(id, dto, actor);
  }

  @Patch('stock-requests/:id/receive')
  @Permissions('stock_requests.view')
  @ResponseMessage('Stock request received at outlet')
  @ApiOperation({ summary: 'Confirm outlet receipt and log any damaged returns' })
  receiveStockRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProcessStockRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.centralKitchenService.receiveStockRequest(id, dto, actor);
  }
}
