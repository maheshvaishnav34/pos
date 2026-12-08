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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { CreateFloorSectionDto } from './dto/create-floor-section.dto.js';
import { CreateTableDto } from './dto/create-table.dto.js';
import { FloorSectionResponseDto, TableResponseDto } from './dto/table-response.dto.js';
import { UpdateFloorSectionDto } from './dto/update-floor-section.dto.js';
import { ListTablesQueryDto, UpdateTableStatusDto } from './dto/update-table-status.dto.js';
import { UpdateTableDto } from './dto/update-table.dto.js';
import type { SectionDeletionResult, TableDeletionResult } from './interfaces/table.interface.js';
import { TablesService } from './tables.service.js';

@ApiTags('Floor Sections & Tables')
@ApiBearerAuth('access-token')
@Controller('outlets/:outletId')
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @Post('sections')
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Floor section created successfully')
  @ApiOperation({ summary: 'Create a floor section within an outlet' })
  @ApiCreatedResponse({ type: FloorSectionResponseDto })
  async createSection(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateFloorSectionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<FloorSectionResponseDto> {
    return this.tablesService.createSection(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('sections')
  @Permissions('tables.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Floor sections retrieved successfully')
  @ApiOperation({ summary: 'List floor sections with table counts' })
  @ApiOkResponse({ type: [FloorSectionResponseDto] })
  async listSections(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<FloorSectionResponseDto[]> {
    return this.tablesService.listSections(outletId, actor);
  }

  @Patch('sections/:id')
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Floor section updated successfully')
  @ApiOperation({ summary: 'Update floor section configuration' })
  @ApiOkResponse({ type: FloorSectionResponseDto })
  async updateSection(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFloorSectionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<FloorSectionResponseDto> {
    return this.tablesService.updateSection(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Delete('sections/:id')
  @HttpCode(HttpStatus.OK)
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Floor section deleted successfully')
  @ApiOperation({ summary: 'Delete an empty floor section' })
  async deleteSection(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<SectionDeletionResult> {
    return this.tablesService.deleteSection(outletId, id, actor, extractRequestMetadata(req));
  }

  @Post('tables')
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table created successfully')
  @ApiOperation({ summary: 'Create a dining table under an outlet floor section' })
  @ApiCreatedResponse({ type: TableResponseDto })
  async createTable(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: CreateTableDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<TableResponseDto> {
    return this.tablesService.createTable(outletId, dto, actor, extractRequestMetadata(req));
  }

  @Get('tables')
  @Permissions('tables.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Tables retrieved successfully')
  @ApiOperation({ summary: 'List tables with status, section, and active reservation' })
  @ApiOkResponse({ type: [TableResponseDto] })
  async listTables(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListTablesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TableResponseDto[]> {
    return this.tablesService.listTables(outletId, query, actor);
  }

  @Get('tables/:id')
  @Permissions('tables.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table details retrieved successfully')
  @ApiOperation({ summary: 'Get table details by ID' })
  @ApiOkResponse({ type: TableResponseDto })
  async getTable(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TableResponseDto> {
    return this.tablesService.getTableById(outletId, id, actor);
  }

  @Patch('tables/:id')
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table updated successfully')
  @ApiOperation({ summary: 'Update table configuration and layout coordinates' })
  @ApiOkResponse({ type: TableResponseDto })
  async updateTable(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTableDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<TableResponseDto> {
    return this.tablesService.updateTable(outletId, id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('tables/:id/status')
  @Permissions('tables.update_status')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table status updated successfully')
  @ApiOperation({ summary: 'Update live table operational status' })
  @ApiOkResponse({ type: TableResponseDto })
  async updateTableStatus(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTableStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<TableResponseDto> {
    return this.tablesService.updateTableStatus(
      outletId,
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Delete('tables/:id')
  @HttpCode(HttpStatus.OK)
  @Permissions('tables.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Table deactivated successfully')
  @ApiOperation({ summary: 'Soft-delete a table (blocked if occupied or reserved)' })
  async deleteTable(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<TableDeletionResult> {
    return this.tablesService.removeTable(outletId, id, actor, extractRequestMetadata(req));
  }
}
