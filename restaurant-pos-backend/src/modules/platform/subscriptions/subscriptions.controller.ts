import {
  Body,
  Controller,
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
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import {
  CreateBusinessSubscriptionDto,
  CreateSubscriptionPlanDto,
  ListBusinessSubscriptionsQueryDto,
  ListSubscriptionPlansQueryDto,
  UpdateBusinessSubscriptionDto,
  UpdateSubscriptionPlanDto,
} from '../dto/subscription.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';

@ApiTags('Platform Admin - Subscriptions')
@ApiBearerAuth()
@Controller('platform')
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get('subscription-plans')
  @Permissions('platform.subscriptions')
  @ResponseMessage('Subscription plans retrieved successfully')
  @ApiOperation({ summary: 'List subscription plans (SUPER_ADMIN only)' })
  listPlans(
    @Query() query: ListSubscriptionPlansQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subscriptionsService.listPlans(query, actor);
  }

  @Post('subscription-plans')
  @Permissions('platform.subscriptions')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Subscription plan created successfully')
  @ApiOperation({ summary: 'Create a subscription plan (SUPER_ADMIN only)' })
  createPlan(
    @Body() dto: CreateSubscriptionPlanDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.subscriptionsService.createPlan(dto, actor, extractRequestMetadata(req));
  }

  @Patch('subscription-plans/:id')
  @Permissions('platform.subscriptions')
  @ResponseMessage('Subscription plan updated successfully')
  @ApiOperation({ summary: 'Update a subscription plan (SUPER_ADMIN only)' })
  updatePlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubscriptionPlanDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.subscriptionsService.updatePlan(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('subscriptions')
  @Permissions('platform.subscriptions')
  @ResponseMessage('Business subscriptions retrieved successfully')
  @ApiOperation({ summary: 'List business subscriptions (SUPER_ADMIN only)' })
  listSubscriptions(
    @Query() query: ListBusinessSubscriptionsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.subscriptionsService.listSubscriptions(query, actor);
  }

  @Post('subscriptions')
  @Permissions('platform.subscriptions')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Business subscription assigned successfully')
  @ApiOperation({ summary: 'Assign a subscription plan to a business (SUPER_ADMIN only)' })
  assignSubscription(
    @Body() dto: CreateBusinessSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.subscriptionsService.assignSubscription(dto, actor, extractRequestMetadata(req));
  }

  @Patch('subscriptions/:id')
  @Permissions('platform.subscriptions')
  @ResponseMessage('Business subscription updated successfully')
  @ApiOperation({ summary: 'Update/upgrade/cancel a business subscription (SUPER_ADMIN only)' })
  updateSubscription(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBusinessSubscriptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.subscriptionsService.updateSubscription(
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }
}
