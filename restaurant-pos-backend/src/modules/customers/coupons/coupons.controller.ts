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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import type {
  CreateCouponDto,
  ListCouponsQueryDto,
  UpdateCouponDto,
  ValidateCouponDto,
} from '../dto/coupon.dto.js';
import { CouponsService } from './coupons.service.js';

@ApiTags('CRM - Coupons')
@ApiBearerAuth('access-token')
@Controller()
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('businesses/:businessId/coupons')
  @Permissions('coupons.manage')
  @ApiOperation({ summary: 'Create a promotional coupon for a business' })
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateCouponDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.couponsService.create(businessId, dto, actor, extractRequestMetadata(req));
  }

  @Get('businesses/:businessId/coupons')
  @Permissions('coupons.view')
  @ApiOperation({ summary: 'List promotional coupons in a business' })
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListCouponsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.couponsService.findAll(businessId, query, actor);
  }

  @Get('businesses/:businessId/coupons/:id')
  @Permissions('coupons.view')
  @ApiOperation({ summary: 'Get coupon detail' })
  findOne(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.couponsService.findOne(businessId, id, actor);
  }

  @Patch('businesses/:businessId/coupons/:id')
  @Permissions('coupons.manage')
  @ApiOperation({ summary: 'Update coupon rules or active state' })
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCouponDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.couponsService.update(businessId, id, dto, actor);
  }

  @Delete('businesses/:businessId/coupons/:id')
  @Permissions('coupons.manage')
  @ApiOperation({ summary: 'Deactivate a promotional coupon' })
  remove(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.couponsService.remove(businessId, id, actor);
  }

  @Post('coupons/validate')
  @HttpCode(HttpStatus.OK)
  @Permissions('coupons.view')
  @ApiOperation({ summary: 'Validate coupon code eligibility and calculate discount preview' })
  validateCoupon(@Body() dto: ValidateCouponDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.couponsService.validateCoupon(dto, actor);
  }
}
