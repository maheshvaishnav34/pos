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
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import { CreateReceiptTemplateDto, UpdateReceiptTemplateDto } from '../dto/receipt-template.dto.js';
import { ReceiptTemplateService } from './receipt-template.service.js';

@ApiTags('Receipt Templates')
@ApiBearerAuth()
@Controller('outlets/:outletId/settings/receipt-templates')
export class ReceiptTemplateController {
  constructor(private readonly receiptTemplateService: ReceiptTemplateService) {}

  @Get()
  @Permissions('settings.view')
  @RequireOutletScope()
  @ResponseMessage('Receipt templates retrieved successfully')
  @ApiOperation({ summary: 'List receipt templates for an outlet' })
  listTemplates(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.receiptTemplateService.listTemplates(outletId, actor);
  }

  @Post()
  @Permissions('settings.manage')
  @RequireOutletScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Receipt template created successfully')
  @ApiOperation({ summary: 'Create a receipt template for an outlet' })
  createTemplate(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateReceiptTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.receiptTemplateService.createTemplate(
      outletId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('settings.manage')
  @RequireOutletScope()
  @ResponseMessage('Receipt template updated successfully')
  @ApiOperation({ summary: 'Update a receipt template' })
  updateTemplate(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReceiptTemplateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.receiptTemplateService.updateTemplate(
      outletId,
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete(':id')
  @Permissions('settings.manage')
  @RequireOutletScope()
  @ResponseMessage('Receipt template deleted successfully')
  @ApiOperation({ summary: 'Delete a receipt template' })
  deleteTemplate(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.receiptTemplateService.deleteTemplate(
      outletId,
      id,
      actor,
      extractRequestMetadata(req),
    );
  }
}
