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
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { BroadcastNotificationDto, ListNotificationsQueryDto } from './dto/notifications.dto.js';
import { NotificationDispatchService } from './notification-dispatch.service.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller()
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly dispatchService: NotificationDispatchService,
  ) {}

  @Get('notifications')
  @Permissions('notifications.view')
  @ResponseMessage('Notifications retrieved successfully')
  @ApiOperation({ summary: 'Get authenticated user notification inbox' })
  getInbox(@Query() query: ListNotificationsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.getInbox(query, actor);
  }

  @Patch('notifications/read-all')
  @Permissions('notifications.view')
  @ResponseMessage('All unread notifications marked as read')
  @ApiOperation({ summary: 'Mark all unread notifications in inbox as read' })
  markAllRead(@CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.markAllRead(actor);
  }

  @Patch('notifications/:id/read')
  @Permissions('notifications.view')
  @ResponseMessage('Notification marked as read')
  @ApiOperation({ summary: 'Mark a notification as read' })
  markRead(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.notificationsService.markRead(id, actor);
  }

  @Delete('notifications/:id')
  @Permissions('notifications.view')
  @ResponseMessage('Notification deleted successfully')
  @ApiOperation({ summary: 'Delete a notification from inbox' })
  deleteNotification(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.notificationsService.deleteNotification(id, actor);
  }

  @Post('outlets/:outletId/notifications/broadcast')
  @Permissions('notifications.manage')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Broadcast notifications dispatched successfully')
  @ApiOperation({ summary: 'Broadcast a notification to all staff members in an outlet' })
  broadcastToOutlet(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: BroadcastNotificationDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.dispatchService.broadcastToOutlet(
      outletId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }
}
