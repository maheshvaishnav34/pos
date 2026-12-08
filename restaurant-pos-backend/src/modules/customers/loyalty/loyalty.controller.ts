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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import type {
  CreateLoyaltyTierDto,
  ListLoyaltyLedgerQueryDto,
  RecordLoyaltyTxDto,
  RedeemLoyaltyDto,
  UpdateLoyaltyTierDto,
} from '../dto/loyalty.dto.js';
import { LoyaltyService } from './loyalty.service.js';

@ApiTags('CRM - Loyalty')
@ApiBearerAuth('access-token')
@Controller()
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Get('businesses/:businessId/loyalty/tiers')
  @Permissions('loyalty.view')
  @ApiOperation({ summary: 'List configured loyalty tiers for a business' })
  listTiers(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.loyaltyService.listTiers(businessId, actor);
  }

  @Post('businesses/:businessId/loyalty/tiers')
  @Permissions('loyalty.manage')
  @ApiOperation({ summary: 'Create a loyalty tier threshold' })
  createTier(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateLoyaltyTierDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.loyaltyService.createTier(businessId, dto, actor, extractRequestMetadata(req));
  }

  @Patch('businesses/:businessId/loyalty/tiers/:tierId')
  @Permissions('loyalty.manage')
  @ApiOperation({ summary: 'Update a loyalty tier threshold' })
  updateTier(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('tierId', ParseUUIDPipe) tierId: string,
    @Body() dto: UpdateLoyaltyTierDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.loyaltyService.updateTier(businessId, tierId, dto, actor);
  }

  @Get('customers/:id/loyalty')
  @Permissions('loyalty.view')
  @ApiOperation({ summary: 'Get customer loyalty balance, tier, and ledger history' })
  getCustomerLoyalty(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListLoyaltyLedgerQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.loyaltyService.getCustomerLoyalty(id, query, actor);
  }

  @Post('customers/:id/loyalty')
  @Permissions('loyalty.manage')
  @ApiOperation({ summary: 'Record a loyalty earn, adjustment, expiry, or referral bonus entry' })
  recordTransaction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordLoyaltyTxDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.loyaltyService.recordTransaction(id, dto, actor, extractRequestMetadata(req));
  }

  @Post('customers/:id/loyalty/redeem')
  @Permissions('loyalty.manage')
  @ApiOperation({ summary: 'Redeem loyalty points from a customer balance' })
  redeemPoints(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RedeemLoyaltyDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.loyaltyService.redeemPoints(id, dto, actor, extractRequestMetadata(req));
  }
}
