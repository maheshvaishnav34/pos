import {
  Body,
  Controller,
  Get,
  Headers,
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
import { Public } from '../../../common/decorators/public.decorator.js';
import { RequireBusinessScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import {
  CreateIntegrationConnectorDto,
  InboundWebhookDto,
  ListWebhookLogsQueryDto,
  UpdateIntegrationConnectorDto,
} from '../dto/integration.dto.js';
import { IntegrationsService } from './integrations.service.js';
import { WebhookLogService } from './webhook-log.service.js';

@ApiTags('Integrations Hub')
@ApiBearerAuth()
@Controller()
export class IntegrationsController {
  constructor(
    private readonly integrationsService: IntegrationsService,
    private readonly webhookLogService: WebhookLogService,
  ) {}

  @Get('businesses/:businessId/integrations')
  @Permissions('integrations.view')
  @RequireBusinessScope()
  @ResponseMessage('Integration connectors retrieved successfully')
  @ApiOperation({ summary: 'List integration connectors for a business (secrets masked)' })
  listConnectors(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.integrationsService.listConnectors(businessId, actor);
  }

  @Post('businesses/:businessId/integrations')
  @Permissions('integrations.manage')
  @RequireBusinessScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Integration connector created successfully')
  @ApiOperation({ summary: 'Create an integration connector with encrypted config' })
  createConnector(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateIntegrationConnectorDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.integrationsService.createConnector(
      businessId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('businesses/:businessId/integrations/:id')
  @Permissions('integrations.manage')
  @RequireBusinessScope()
  @ResponseMessage('Integration connector updated successfully')
  @ApiOperation({ summary: 'Update an integration connector' })
  updateConnector(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIntegrationConnectorDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.integrationsService.updateConnector(
      businessId,
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('integrations/:id/test')
  @Permissions('integrations.manage')
  @ResponseMessage('Integration connector health check executed')
  @ApiOperation({ summary: 'Run health check ping on an integration connector' })
  testHealth(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.integrationsService.testHealth(id, actor);
  }

  @Get('integrations/:id/webhook-logs')
  @Permissions('integrations.view')
  @ResponseMessage('Webhook logs retrieved successfully')
  @ApiOperation({ summary: 'List append-only webhook logs for an integration connector' })
  listWebhookLogs(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListWebhookLogsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.webhookLogService.listLogsForConnector(id, query, actor);
  }

  @Post('integrations/:id/webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Inbound webhook processed successfully')
  @ApiOperation({ summary: 'Receive and log an inbound webhook event for a connector' })
  handleInboundWebhook(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InboundWebhookDto,
    @Headers('x-webhook-secret') webhookSecret?: string,
  ) {
    return this.integrationsService.handleInboundWebhook(id, dto, webhookSecret);
  }
}
