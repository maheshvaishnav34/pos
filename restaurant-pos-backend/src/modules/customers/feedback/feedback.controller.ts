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
  CreateFeedbackDto,
  ListFeedbackQueryDto,
  RespondFeedbackDto,
  UpdateFeedbackDto,
} from '../dto/feedback.dto.js';
import { FeedbackService } from './feedback.service.js';

@ApiTags('CRM - Feedback')
@ApiBearerAuth('access-token')
@Controller()
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post('outlets/:outletId/feedback')
  @Permissions('feedback.view')
  @ApiOperation({ summary: 'Submit customer feedback or complaint ticket for an outlet' })
  create(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateFeedbackDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.feedbackService.create(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('outlets/:outletId/feedback')
  @Permissions('feedback.view')
  @ApiOperation({ summary: 'List customer feedback tickets for an outlet' })
  findAll(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListFeedbackQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.feedbackService.findAll(outletId, query, actor);
  }

  @Patch('outlets/:outletId/feedback/:id')
  @Permissions('feedback.respond')
  @ApiOperation({ summary: 'Update feedback ticket status or notes' })
  update(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeedbackDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.feedbackService.update(outletId, id, dto, actor);
  }

  @Patch('feedback/:id/respond')
  @Permissions('feedback.respond')
  @ApiOperation({ summary: 'Respond to and resolve a customer feedback ticket' })
  respond(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondFeedbackDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.feedbackService.respond(id, dto, actor, extractRequestMetadata(req));
  }
}
