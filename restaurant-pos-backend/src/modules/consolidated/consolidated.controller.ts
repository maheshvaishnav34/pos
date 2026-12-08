import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ConsolidatedService } from './consolidated.service.js';
import {
  ConsolidatedDateRangeQueryDto,
  ConsolidatedInventoryQueryDto,
} from './dto/consolidated-query.dto.js';

@ApiTags('Consolidated Multi-Outlet Reports')
@ApiBearerAuth()
@Controller('businesses/:businessId/consolidated')
export class ConsolidatedController {
  constructor(private readonly consolidatedService: ConsolidatedService) {}

  @Get('sales')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Consolidated sales summary retrieved successfully')
  @ApiOperation({ summary: 'Cross-outlet consolidated sales summary (cached for 5m)' })
  getSalesSummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedDateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getSalesSummary(businessId, query, actor);
  }

  @Get('orders')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Consolidated orders summary retrieved successfully')
  @ApiOperation({ summary: 'Cross-outlet consolidated orders summary (cached for 5m)' })
  getOrdersSummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedDateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getOrdersSummary(businessId, query, actor);
  }

  @Get('payments')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Consolidated payments summary retrieved successfully')
  @ApiOperation({ summary: 'Cross-outlet consolidated payments summary (cached for 5m)' })
  getPaymentsSummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedDateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getPaymentsSummary(businessId, query, actor);
  }

  @Get('inventory')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Consolidated inventory summary retrieved successfully')
  @ApiOperation({ summary: 'Cross-outlet consolidated stock & alert summary (cached for 5m)' })
  getInventorySummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedInventoryQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getInventorySummary(businessId, query, actor);
  }

  @Get('staff')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Consolidated staff attendance summary retrieved successfully')
  @ApiOperation({ summary: 'Cross-outlet consolidated staff & attendance summary (cached for 5m)' })
  getStaffSummary(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedDateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getStaffSummary(businessId, query, actor);
  }

  @Get('outlet-comparison')
  @Permissions('consolidated.view')
  @RequireBusinessScope()
  @ResponseMessage('Outlet performance comparison retrieved successfully')
  @ApiOperation({ summary: 'Side-by-side performance comparison across business outlets' })
  getOutletComparison(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ConsolidatedDateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.consolidatedService.getOutletComparison(businessId, query, actor);
  }
}
