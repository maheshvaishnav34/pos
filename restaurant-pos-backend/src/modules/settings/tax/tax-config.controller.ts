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
import { ResponseMessage } from '../../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope } from '../../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import {
  CreateTaxConfigDto,
  ListTaxConfigQueryDto,
  UpdateTaxConfigDto,
} from '../dto/tax-config.dto.js';
import { TaxConfigService } from './tax-config.service.js';

@ApiTags('Tax Configuration')
@ApiBearerAuth()
@Controller('businesses/:businessId/settings/tax')
export class TaxConfigController {
  constructor(private readonly taxConfigService: TaxConfigService) {}

  @Get()
  @Permissions('settings.view')
  @RequireBusinessScope()
  @ResponseMessage('Tax configurations retrieved successfully')
  @ApiOperation({ summary: 'List business tax configurations' })
  listTaxConfigs(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListTaxConfigQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.taxConfigService.listTaxConfigs(businessId, query, actor);
  }

  @Post()
  @Permissions('tax.manage')
  @RequireBusinessScope()
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Tax configuration created successfully')
  @ApiOperation({ summary: 'Create a tax rule for a business' })
  createTaxConfig(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateTaxConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.taxConfigService.createTaxConfig(
      businessId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch(':id')
  @Permissions('tax.manage')
  @RequireBusinessScope()
  @ResponseMessage('Tax configuration updated successfully')
  @ApiOperation({ summary: 'Update a tax rule' })
  updateTaxConfig(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaxConfigDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.taxConfigService.updateTaxConfig(
      businessId,
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete(':id')
  @Permissions('tax.manage')
  @RequireBusinessScope()
  @ResponseMessage('Tax configuration deleted successfully')
  @ApiOperation({ summary: 'Delete a tax rule' })
  deleteTaxConfig(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.taxConfigService.deleteTaxConfig(
      businessId,
      id,
      actor,
      extractRequestMetadata(req),
    );
  }
}
