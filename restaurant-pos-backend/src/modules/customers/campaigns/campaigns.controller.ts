import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { CampaignsService } from './campaigns.service.js';

@ApiTags('CRM Tags, Merge & Campaigns')
@ApiBearerAuth('access-token')
@Controller()
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get('businesses/:businessId/customer-tags')
  @Permissions('customers.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Customer tags retrieved')
  listTags(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.listTags(businessId, actor);
  }

  @Post('businesses/:businessId/customer-tags')
  @Permissions('campaigns.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Customer tag created')
  createTag(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: { name: string; color?: string; discountPercent?: string; description?: string },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.createTag(businessId, dto, actor);
  }

  @Delete('businesses/:businessId/customer-tags/:tagId')
  @Permissions('campaigns.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Customer tag deleted')
  deleteTag(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('tagId', ParseUUIDPipe) tagId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.deleteTag(businessId, tagId, actor);
  }

  @Post('customers/:customerId/tags')
  @Permissions('customers.manage')
  @ResponseMessage('Tag assigned to customer')
  assignTag(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() dto: { tagId: string },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.assignTag(customerId, dto.tagId, actor);
  }

  @Delete('customers/:customerId/tags/:tagId')
  @Permissions('customers.manage')
  @ResponseMessage('Tag removed from customer')
  removeTag(
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Param('tagId', ParseUUIDPipe) tagId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.removeTag(customerId, tagId, actor);
  }

  @Post('businesses/:businessId/customers/merge')
  @Permissions('customers.merge')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Duplicate customer profiles merged')
  mergeCustomers(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: { primaryCustomerId: string; duplicateCustomerId: string },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.mergeCustomers(businessId, dto, actor);
  }

  @Get('businesses/:businessId/campaigns')
  @Permissions('campaigns.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Campaigns retrieved')
  listCampaigns(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.listCampaigns(businessId, actor);
  }

  @Post('businesses/:businessId/campaigns')
  @Permissions('campaigns.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Campaign created')
  createCampaign(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body()
    dto: {
      name: string;
      triggerType: string;
      channel?: string;
      targetTagIds?: string[];
      messageTemplate: string;
      couponId?: string;
      scheduledAt?: string;
    },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.createCampaign(businessId, dto, actor);
  }

  @Post('businesses/:businessId/campaigns/:campaignId/execute')
  @Permissions('campaigns.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Campaign executed')
  executeCampaign(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.campaignsService.executeCampaign(businessId, campaignId, actor);
  }
}
