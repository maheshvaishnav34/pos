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
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { SkipResponseTransform } from '../../common/decorators/skip-response-transform.decorator.js';
import { RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../common/utils/request-meta.util.js';
import { MenuScheduleType } from '../../generated/prisma/enums.js';
import { AvailabilityService } from './availability/availability.service.js';
import {
  CheckItemAvailabilityQueryDto,
  ItemAvailabilityEvaluationResponseDto,
  UpdateItemAvailabilityDto,
} from './availability/dto/availability.dto.js';
import { CategoriesService } from './categories/categories.service.js';
import {
  CreateMenuCategoryDto,
  DeleteMenuCategoryQueryDto,
  DuplicateMenuCategoryDto,
  ListMenuCategoriesQueryDto,
  MenuCategoryResponseDto,
  ReorderMenuCategoriesDto,
  UpdateMenuCategoryDto,
} from './categories/dto/category.dto.js';
import { ChannelsService } from './channels/channels.service.js';
import {
  CreateMenuChannelDto,
  ListMenuChannelsQueryDto,
  MenuChannelItemResponseDto,
  MenuChannelResponseDto,
  UpdateMenuChannelDto,
  UpsertChannelItemsDto,
} from './channels/dto/channel.dto.js';
import { CombosService } from './combos/combos.service.js';
import {
  ComboResponseDto,
  CreateComboDto,
  ListCombosQueryDto,
  UpdateComboDto,
} from './combos/dto/combo.dto.js';
import { ExportMenuQueryDto } from './exports/dto/export.dto.js';
import { MenuExportService } from './exports/menu-export.service.js';
import {
  CommitMenuImportDto,
  MenuImportCommitResponseDto,
  MenuImportPreviewResponseDto,
  PreviewMenuImportDto,
} from './imports/dto/import.dto.js';
import { MenuImportService } from './imports/menu-import.service.js';
import type { PaginatedMenuResult } from './interfaces/menu-common.interface.js';
import type { UploadedBinaryFile } from './interfaces/menu-storage.interface.js';
import {
  CreateMenuItemDto,
  DuplicateMenuItemDto,
  ListMenuItemsQueryDto,
  MenuItemResponseDto,
  UpdateMenuItemDto,
} from './items/dto/menu-item.dto.js';
import { ItemsService } from './items/items.service.js';
import { MenuService, type MenuCatalogOverviewResponse } from './menu.service.js';
import {
  AssignItemModifierGroupsDto,
  CreateModifierGroupDto,
  CreateModifierOptionDto,
  ListModifierGroupsQueryDto,
  ModifierGroupResponseDto,
  ModifierOptionResponseDto,
  UpdateModifierGroupDto,
  UpdateModifierOptionDto,
} from './modifiers/dto/modifier.dto.js';
import { ModifiersService } from './modifiers/modifiers.service.js';
import {
  GetOutletMenuQueryDto,
  OutletResolvedMenuResponseDto,
  UpdateOutletMenuDto,
} from './outlet-menus/dto/outlet-menu.dto.js';
import { OutletMenusService } from './outlet-menus/outlet-menus.service.js';
import {
  ItemPricingOverviewResponseDto,
  MenuPriceRuleResponseDto,
  ResolveItemPriceQueryDto,
  UpsertMenuPriceDto,
} from './pricing/dto/pricing.dto.js';
import { PricingService } from './pricing/pricing.service.js';
import {
  CreateMenuScheduleDto,
  ListMenuSchedulesQueryDto,
  MenuScheduleResponseDto,
  UpdateMenuScheduleDto,
} from './schedules/dto/schedule.dto.js';
import { SchedulesService } from './schedules/schedules.service.js';
import {
  CreateMenuItemVariantDto,
  UpdateMenuItemVariantDto,
  VariantResponseDto,
} from './variants/dto/variant.dto.js';
import { VariantsService } from './variants/variants.service.js';
import {
  CreateMenuVersionDto,
  ExecuteMenuPublishDto,
  ListMenuVersionsQueryDto,
  MenuPublishJobResponseDto,
  MenuPublishPreviewResponseDto,
  MenuVersionResponseDto,
  PreviewMenuPublishDto,
  RestoreMenuVersionDto,
  RetryMenuPublishDto,
} from './versioning/dto/versioning.dto.js';
import { MenuPublishService } from './versioning/menu-publish.service.js';
import { type MenuSnapshotPayload, VersioningService } from './versioning/versioning.service.js';

@ApiTags('Menu')
@ApiBearerAuth('access-token')
@Controller()
export class MenuController {
  constructor(
    private readonly menuService: MenuService,
    private readonly categoriesService: CategoriesService,
    private readonly itemsService: ItemsService,
    private readonly variantsService: VariantsService,
    private readonly modifiersService: ModifiersService,
    private readonly combosService: CombosService,
    private readonly channelsService: ChannelsService,
    private readonly schedulesService: SchedulesService,
    private readonly pricingService: PricingService,
    private readonly availabilityService: AvailabilityService,
    private readonly outletMenusService: OutletMenusService,
    private readonly menuImportService: MenuImportService,
    private readonly menuExportService: MenuExportService,
    private readonly versioningService: VersioningService,
    private readonly menuPublishService: MenuPublishService,
  ) {}

  @Get('menu/summary')
  @Permissions('menu.view')
  @ResponseMessage('Menu catalog overview retrieved successfully')
  @ApiOperation({ summary: 'Get catalog overview counts and latest published version' })
  @ApiQuery({ name: 'businessId', required: false })
  getOverview(
    @Query('businessId') businessId: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuCatalogOverviewResponse> {
    return this.menuService.getCatalogOverview(businessId, actor, extractRequestMetadata(req));
  }

  // ==================== CATEGORIES ====================

  @Post('menu/categories')
  @Permissions('menu.manage')
  @ResponseMessage('Menu category created successfully')
  @ApiOperation({ summary: 'Create a menu category or subcategory' })
  @ApiCreatedResponse({ type: MenuCategoryResponseDto })
  createCategory(
    @Body() dto: CreateMenuCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuCategoryResponseDto> {
    return this.categoriesService.create(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/categories')
  @Permissions('menu.view')
  @ResponseMessage('Menu categories retrieved successfully')
  @ApiOperation({ summary: 'List menu categories with search, hierarchy, and pagination' })
  listCategories(
    @Query() query: ListMenuCategoriesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PaginatedMenuResult<MenuCategoryResponseDto>> {
    return this.categoriesService.list(query, actor, extractRequestMetadata(req));
  }

  @Patch('menu/categories/reorder')
  @Permissions('menu.manage')
  @ResponseMessage('Menu categories reordered successfully')
  @ApiOperation({ summary: 'Reorder categories within a business' })
  reorderCategories(
    @Body() dto: ReorderMenuCategoriesDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ updatedCount: number }> {
    return this.categoriesService.reorder(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/categories/:id')
  @Permissions('menu.view')
  @ResponseMessage('Menu category retrieved successfully')
  @ApiOperation({ summary: 'Get category details by ID' })
  @ApiOkResponse({ type: MenuCategoryResponseDto })
  getCategoryById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuCategoryResponseDto> {
    return this.categoriesService.getById(id, actor, extractRequestMetadata(req));
  }

  @Patch('menu/categories/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu category updated successfully')
  @ApiOperation({ summary: 'Update a menu category' })
  @ApiOkResponse({ type: MenuCategoryResponseDto })
  updateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuCategoryResponseDto> {
    return this.categoriesService.update(id, dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/categories/:id/duplicate')
  @Permissions('menu.manage')
  @ResponseMessage('Menu category duplicated successfully')
  @ApiOperation({ summary: 'Duplicate a category (optionally copying its items)' })
  @ApiCreatedResponse({ type: MenuCategoryResponseDto })
  duplicateCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DuplicateMenuCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuCategoryResponseDto> {
    return this.categoriesService.duplicate(id, dto, actor, extractRequestMetadata(req));
  }

  @Delete('menu/categories/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu category deleted successfully')
  @ApiOperation({ summary: 'Delete a category after checking dependencies or reassigning items' })
  deleteCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DeleteMenuCategoryQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    return this.categoriesService.delete(id, query, actor, extractRequestMetadata(req));
  }

  // ==================== MENU ITEMS & VARIANTS ====================

  @Post('menu/items')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item created successfully')
  @ApiOperation({ summary: 'Create a menu item' })
  @ApiCreatedResponse({ type: MenuItemResponseDto })
  createItem(
    @Body() dto: CreateMenuItemDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuItemResponseDto> {
    return this.itemsService.create(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/items')
  @Permissions('menu.view')
  @ResponseMessage('Menu items retrieved successfully')
  @ApiOperation({ summary: 'List menu items with search, filters, and pagination' })
  listItems(
    @Query() query: ListMenuItemsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PaginatedMenuResult<MenuItemResponseDto>> {
    return this.itemsService.list(query, actor, extractRequestMetadata(req));
  }

  @Get('menu/items/:id')
  @Permissions('menu.view')
  @ResponseMessage('Menu item retrieved successfully')
  @ApiOperation({ summary: 'Get menu item details including variants' })
  @ApiOkResponse({ type: MenuItemResponseDto })
  getItemById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuItemResponseDto> {
    return this.itemsService.getById(id, actor, extractRequestMetadata(req));
  }

  @Patch('menu/items/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item updated successfully')
  @ApiOperation({ summary: 'Update a menu item' })
  @ApiOkResponse({ type: MenuItemResponseDto })
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuItemDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuItemResponseDto> {
    return this.itemsService.update(id, dto, actor, extractRequestMetadata(req));
  }

  @Delete('menu/items/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item deleted successfully')
  @ApiOperation({ summary: 'Delete a menu item if not referenced by combos' })
  deleteItem(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    return this.itemsService.delete(id, actor, extractRequestMetadata(req));
  }

  @Post('menu/items/:id/duplicate')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item duplicated successfully')
  @ApiOperation({ summary: 'Duplicate a menu item with its variants and modifier links' })
  @ApiCreatedResponse({ type: MenuItemResponseDto })
  duplicateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DuplicateMenuItemDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuItemResponseDto> {
    return this.itemsService.duplicate(id, dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/items/:id/image')
  @Permissions('menu.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  @ResponseMessage('Menu item image uploaded successfully')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload an image for a menu item (JPEG/PNG/WEBP, max 2MB)' })
  @ApiOkResponse({ type: MenuItemResponseDto })
  uploadItemImage(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuItemResponseDto> {
    return this.itemsService.uploadImage(id, file, actor, extractRequestMetadata(req));
  }

  @Post('menu/items/:id/variants')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item variant created successfully')
  @ApiOperation({ summary: 'Add a size/portion variant to a menu item' })
  @ApiCreatedResponse({ type: VariantResponseDto })
  createVariant(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMenuItemVariantDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<VariantResponseDto> {
    return this.variantsService.create(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('menu/variants/:variantId')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item variant updated successfully')
  @ApiOperation({ summary: 'Update a menu item variant' })
  @ApiOkResponse({ type: VariantResponseDto })
  updateVariant(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @Body() dto: UpdateMenuItemVariantDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<VariantResponseDto> {
    return this.variantsService.update(variantId, dto, actor, extractRequestMetadata(req));
  }

  @Delete('menu/variants/:variantId')
  @Permissions('menu.manage')
  @ResponseMessage('Menu item variant deleted successfully')
  @ApiOperation({ summary: 'Delete a menu item variant if not referenced by combos' })
  deleteVariant(
    @Param('variantId', ParseUUIDPipe) variantId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    return this.variantsService.delete(variantId, actor, extractRequestMetadata(req));
  }

  @Post('menu/items/:id/modifier-groups')
  @Permissions('menu.manage')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Modifier groups assigned to menu item successfully')
  @ApiOperation({ summary: 'Assign or replace reusable modifier groups linked to an item' })
  assignModifierGroups(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignItemModifierGroupsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ModifierGroupResponseDto[]> {
    return this.modifiersService.assignGroupsToItem(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/items/:id/prices')
  @Permissions('menu.view')
  @ResponseMessage('Menu item prices retrieved successfully')
  @ApiOperation({ summary: 'List item price rules and resolve effective Decimal price' })
  @ApiOkResponse({ type: ItemPricingOverviewResponseDto })
  getItemPrices(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ResolveItemPriceQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ItemPricingOverviewResponseDto> {
    return this.pricingService.getItemPrices(id, query, actor, extractRequestMetadata(req));
  }

  @Post('menu/items/:id/prices')
  @Permissions('menu.pricing.manage')
  @ResponseMessage('Menu item price rule saved successfully')
  @ApiOperation({
    summary: 'Create or update an outlet/channel/variant price override for an item',
  })
  @ApiCreatedResponse({ type: MenuPriceRuleResponseDto })
  upsertItemPrice(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertMenuPriceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuPriceRuleResponseDto> {
    return this.pricingService.createOrUpdatePriceRule(dto, actor, extractRequestMetadata(req), id);
  }

  @Get('menu/items/:id/availability')
  @Permissions('menu.view')
  @ResponseMessage('Menu item availability evaluated successfully')
  @ApiOperation({
    summary:
      'Evaluate live availability considering status, outlet/channel rules, stock, and schedules',
  })
  @ApiOkResponse({ type: ItemAvailabilityEvaluationResponseDto })
  getItemAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CheckItemAvailabilityQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ItemAvailabilityEvaluationResponseDto> {
    return this.availabilityService.getItemAvailability(
      id,
      query,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Patch('menu/items/:id/availability')
  @Permissions('menu.availability.manage')
  @ResponseMessage('Menu item availability updated successfully')
  @ApiOperation({ summary: 'Toggle manual ON/OFF or SOLD_OUT status for a business or outlet' })
  @ApiOkResponse({ type: ItemAvailabilityEvaluationResponseDto })
  updateItemAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateItemAvailabilityDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ItemAvailabilityEvaluationResponseDto> {
    return this.availabilityService.updateItemAvailability(
      id,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  // ==================== MODIFIERS ====================

  @Post('menu/modifier-groups')
  @Permissions('menu.manage')
  @ResponseMessage('Modifier group created successfully')
  @ApiOperation({ summary: 'Create a reusable modifier group' })
  @ApiCreatedResponse({ type: ModifierGroupResponseDto })
  createModifierGroup(
    @Body() dto: CreateModifierGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ModifierGroupResponseDto> {
    return this.modifiersService.createGroup(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/modifier-groups')
  @Permissions('menu.view')
  @ResponseMessage('Modifier groups retrieved successfully')
  @ApiOperation({ summary: 'List modifier groups and their options' })
  listModifierGroups(
    @Query() query: ListModifierGroupsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PaginatedMenuResult<ModifierGroupResponseDto>> {
    return this.modifiersService.listGroups(query, actor, extractRequestMetadata(req));
  }

  @Patch('menu/modifier-groups/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Modifier group updated successfully')
  @ApiOperation({ summary: 'Update modifier group rules (mandatory, min/max selections)' })
  @ApiOkResponse({ type: ModifierGroupResponseDto })
  updateModifierGroup(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateModifierGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ModifierGroupResponseDto> {
    return this.modifiersService.updateGroup(id, dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/modifier-groups/:id/options')
  @Permissions('menu.manage')
  @ResponseMessage('Modifier option created successfully')
  @ApiOperation({ summary: 'Add an option to a modifier group' })
  @ApiCreatedResponse({ type: ModifierOptionResponseDto })
  addModifierOption(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateModifierOptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ModifierOptionResponseDto> {
    return this.modifiersService.addOption(id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('menu/modifier-options/:optionId')
  @Permissions('menu.manage')
  @ResponseMessage('Modifier option updated successfully')
  @ApiOperation({ summary: 'Update a modifier option' })
  @ApiOkResponse({ type: ModifierOptionResponseDto })
  updateModifierOption(
    @Param('optionId', ParseUUIDPipe) optionId: string,
    @Body() dto: UpdateModifierOptionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ModifierOptionResponseDto> {
    return this.modifiersService.updateOption(optionId, dto, actor, extractRequestMetadata(req));
  }

  // ==================== COMBOS ====================

  @Post('menu/combos')
  @Permissions('menu.manage')
  @ResponseMessage('Combo created successfully')
  @ApiOperation({ summary: 'Create a combo / meal bundle' })
  @ApiCreatedResponse({ type: ComboResponseDto })
  createCombo(
    @Body() dto: CreateComboDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ComboResponseDto> {
    return this.combosService.create(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/combos')
  @Permissions('menu.view')
  @ResponseMessage('Combos retrieved successfully')
  @ApiOperation({ summary: 'List combos for a business' })
  listCombos(
    @Query() query: ListCombosQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<PaginatedMenuResult<ComboResponseDto>> {
    return this.combosService.list(query, actor, extractRequestMetadata(req));
  }

  @Get('menu/combos/:id')
  @Permissions('menu.view')
  @ResponseMessage('Combo retrieved successfully')
  @ApiOperation({ summary: 'Get combo details' })
  @ApiOkResponse({ type: ComboResponseDto })
  getComboById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ComboResponseDto> {
    return this.combosService.getById(id, actor, extractRequestMetadata(req));
  }

  @Patch('menu/combos/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Combo updated successfully')
  @ApiOperation({ summary: 'Update combo details and component items' })
  @ApiOkResponse({ type: ComboResponseDto })
  updateCombo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateComboDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<ComboResponseDto> {
    return this.combosService.update(id, dto, actor, extractRequestMetadata(req));
  }

  // ==================== PRICING & SCHEDULES ====================

  @Post('menu/pricing')
  @Permissions('menu.pricing.manage')
  @ResponseMessage('Menu price rule saved successfully')
  @ApiOperation({ summary: 'Create or update a contextual menu price rule' })
  @ApiCreatedResponse({ type: MenuPriceRuleResponseDto })
  upsertPriceRule(
    @Body() dto: UpsertMenuPriceDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuPriceRuleResponseDto> {
    return this.pricingService.createOrUpdatePriceRule(dto, actor, extractRequestMetadata(req));
  }

  @Delete('menu/pricing/:priceId')
  @Permissions('menu.pricing.manage')
  @ResponseMessage('Menu price rule deleted successfully')
  @ApiOperation({ summary: 'Delete a menu price rule' })
  deletePriceRule(
    @Param('priceId', ParseUUIDPipe) priceId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    return this.pricingService.deletePriceRule(priceId, actor, extractRequestMetadata(req));
  }

  @Post('menu/pricing/schedules')
  @Permissions('menu.pricing.manage')
  @ResponseMessage('Pricing schedule created successfully')
  @ApiOperation({ summary: 'Create a day/time-based pricing schedule (happy hour, seasonal)' })
  @ApiCreatedResponse({ type: MenuScheduleResponseDto })
  createPricingSchedule(
    @Body() dto: CreateMenuScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuScheduleResponseDto> {
    return this.schedulesService.create(
      dto,
      actor,
      extractRequestMetadata(req),
      MenuScheduleType.PRICING,
    );
  }

  @Get('menu/pricing/schedules')
  @Permissions('menu.view')
  @ResponseMessage('Pricing schedules retrieved successfully')
  @ApiOperation({ summary: 'List active or historical pricing schedules' })
  listPricingSchedules(
    @Query() query: ListMenuSchedulesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuScheduleResponseDto[]> {
    return this.schedulesService.list(
      { ...query, scheduleType: MenuScheduleType.PRICING },
      actor,
      extractRequestMetadata(req),
    );
  }

  @Post('menu/schedules')
  @Permissions('menu.manage')
  @ResponseMessage('Menu schedule created successfully')
  @ApiOperation({
    summary: 'Create an availability or pricing schedule (supports overnight windows)',
  })
  @ApiCreatedResponse({ type: MenuScheduleResponseDto })
  createSchedule(
    @Body() dto: CreateMenuScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuScheduleResponseDto> {
    return this.schedulesService.create(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/schedules')
  @Permissions('menu.view')
  @ResponseMessage('Menu schedules retrieved successfully')
  @ApiOperation({ summary: 'List menu schedules' })
  listSchedules(
    @Query() query: ListMenuSchedulesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuScheduleResponseDto[]> {
    return this.schedulesService.list(query, actor, extractRequestMetadata(req));
  }

  @Patch('menu/schedules/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu schedule updated successfully')
  @ApiOperation({ summary: 'Update a menu schedule with overlap validation' })
  @ApiOkResponse({ type: MenuScheduleResponseDto })
  updateSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuScheduleDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuScheduleResponseDto> {
    return this.schedulesService.update(id, dto, actor, extractRequestMetadata(req));
  }

  @Delete('menu/schedules/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu schedule deleted successfully')
  @ApiOperation({ summary: 'Delete a menu schedule' })
  deleteSchedule(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<{ deleted: true; id: string }> {
    return this.schedulesService.delete(id, actor, extractRequestMetadata(req));
  }

  // ==================== CHANNELS ====================

  @Post('menu/channels')
  @Permissions('menu.manage')
  @ResponseMessage('Menu channel created successfully')
  @ApiOperation({ summary: 'Create a sales channel (Dine-in, Takeaway, Delivery, Third-party)' })
  @ApiCreatedResponse({ type: MenuChannelResponseDto })
  createChannel(
    @Body() dto: CreateMenuChannelDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuChannelResponseDto> {
    return this.channelsService.create(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/channels')
  @Permissions('menu.view')
  @ResponseMessage('Menu channels retrieved successfully')
  @ApiOperation({ summary: 'List sales channels for a business' })
  listChannels(
    @Query() query: ListMenuChannelsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuChannelResponseDto[]> {
    return this.channelsService.list(query, actor, extractRequestMetadata(req));
  }

  @Patch('menu/channels/:id')
  @Permissions('menu.manage')
  @ResponseMessage('Menu channel updated successfully')
  @ApiOperation({ summary: 'Update channel activation or metadata' })
  @ApiOkResponse({ type: MenuChannelResponseDto })
  updateChannel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMenuChannelDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuChannelResponseDto> {
    return this.channelsService.update(id, dto, actor, extractRequestMetadata(req));
  }

  @Put('menu/channels/:id/items')
  @Permissions('menu.manage')
  @ResponseMessage('Channel items updated successfully')
  @ApiOperation({ summary: 'Enable/disable items and configure channel-specific prices' })
  upsertChannelItems(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertChannelItemsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuChannelItemResponseDto[]> {
    return this.channelsService.upsertChannelItems(id, dto, actor, extractRequestMetadata(req));
  }

  // ==================== OUTLET MENUS ====================

  @Get('outlets/:outletId/menu')
  @Permissions('menu.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet menu retrieved successfully')
  @ApiOperation({ summary: 'Resolve effective menu, prices, and availability for an outlet' })
  @ApiOkResponse({ type: OutletResolvedMenuResponseDto })
  getOutletMenu(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: GetOutletMenuQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletResolvedMenuResponseDto> {
    return this.outletMenusService.getOutletMenu(
      outletId,
      query,
      actor,
      extractRequestMetadata(req),
    );
  }

  @Put('outlets/:outletId/menu')
  @Permissions('menu.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet menu updated successfully')
  @ApiOperation({ summary: 'Configure outlet menu category/item overrides and custom pricing' })
  @ApiOkResponse({ type: OutletResolvedMenuResponseDto })
  updateOutletMenu(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: UpdateOutletMenuDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<OutletResolvedMenuResponseDto> {
    return this.outletMenusService.updateOutletMenu(
      outletId,
      dto,
      actor,
      extractRequestMetadata(req),
    );
  }

  // ==================== IMPORT & EXPORT ====================

  @Post('menu/import/preview')
  @Permissions('menu.manage')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024 } }))
  @ResponseMessage('CSV menu import preview generated successfully')
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({ summary: 'Validate CSV menu import rows and generate preview job' })
  @ApiOkResponse({ type: MenuImportPreviewResponseDto })
  previewImport(
    @Body() dto: PreviewMenuImportDto,
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuImportPreviewResponseDto> {
    return this.menuImportService.preview(dto, file, actor, extractRequestMetadata(req));
  }

  @Post('menu/import/commit')
  @Permissions('menu.manage')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('CSV menu import committed successfully')
  @ApiOperation({ summary: 'Atomically commit a validated menu import preview job' })
  @ApiOkResponse({ type: MenuImportCommitResponseDto })
  commitImport(
    @Body() dto: CommitMenuImportDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuImportCommitResponseDto> {
    return this.menuImportService.commit(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/export')
  @Permissions('menu.view')
  @SkipResponseTransform()
  @ApiOperation({ summary: 'Export business menu catalog as formula-safe UTF-8 CSV' })
  async exportMenuCsv(
    @Query() query: ExportMenuQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const result = await this.menuExportService.exportCsv(
      query,
      actor,
      extractRequestMetadata(req),
    );
    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    return new StreamableFile(Buffer.from(result.csvContent, 'utf8'));
  }

  // ==================== VERSIONING & PUBLISHING ====================

  @Post('menu/versions')
  @Permissions('menu.publish')
  @ResponseMessage('Menu version snapshot created successfully')
  @ApiOperation({ summary: 'Create an immutable menu version snapshot' })
  @ApiCreatedResponse({ type: MenuVersionResponseDto })
  createVersion(
    @Body() dto: CreateMenuVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuVersionResponseDto> {
    return this.versioningService.createVersion(dto, actor, extractRequestMetadata(req));
  }

  @Get('menu/versions')
  @Permissions('menu.view')
  @ResponseMessage('Menu versions retrieved successfully')
  @ApiOperation({ summary: 'List historical menu versions for a business' })
  listVersions(
    @Query() query: ListMenuVersionsQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuVersionResponseDto[]> {
    return this.versioningService.listVersions(query, actor, extractRequestMetadata(req));
  }

  @Get('menu/versions/:id')
  @Permissions('menu.view')
  @ResponseMessage('Menu version details retrieved successfully')
  @ApiOperation({ summary: 'Get immutable snapshot details of a menu version' })
  getVersionById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuVersionResponseDto & { snapshot: MenuSnapshotPayload }> {
    return this.versioningService.getVersionById(id, actor, extractRequestMetadata(req));
  }

  @Post('menu/versions/:id/restore')
  @Permissions('menu.publish')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Menu version restored safely as a new version')
  @ApiOperation({
    summary: 'Restore active catalog from a previous snapshot without deleting history',
  })
  @ApiOkResponse({ type: MenuVersionResponseDto })
  restoreVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RestoreMenuVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuVersionResponseDto> {
    return this.versioningService.restoreVersion(id, dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/publish/preview')
  @Permissions('menu.publish')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Menu publish preview generated successfully')
  @ApiOperation({ summary: 'Preview impact of publishing head-office menu to selected outlets' })
  @ApiOkResponse({ type: MenuPublishPreviewResponseDto })
  previewPublish(
    @Body() dto: PreviewMenuPublishDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuPublishPreviewResponseDto> {
    return this.menuPublishService.previewPublish(dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/publish')
  @Permissions('menu.publish')
  @ResponseMessage('Menu published to outlets')
  @ApiOperation({ summary: 'Publish head-office menu to outlets with override merge policy' })
  @ApiCreatedResponse({ type: MenuPublishJobResponseDto })
  executePublish(
    @Body() dto: ExecuteMenuPublishDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuPublishJobResponseDto> {
    return this.menuPublishService.executePublish(dto, actor, extractRequestMetadata(req));
  }

  @Post('menu/publish/:jobId/retry')
  @Permissions('menu.publish')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Failed outlet publish jobs retried')
  @ApiOperation({ summary: 'Retry publishing for failed outlets in a publish job' })
  @ApiOkResponse({ type: MenuPublishJobResponseDto })
  retryPublish(
    @Param('jobId', ParseUUIDPipe) jobId: string,
    @Body() dto: RetryMenuPublishDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ): Promise<MenuPublishJobResponseDto> {
    return this.menuPublishService.retryPublish(jobId, dto, actor, extractRequestMetadata(req));
  }
}
