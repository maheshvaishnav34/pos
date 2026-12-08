import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { MenuItemType, MenuRecordStatus, type Prisma } from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { PaginatedMenuResult } from '../interfaces/menu-common.interface.js';
import {
  FILE_STORAGE_PORT,
  type FileStoragePort,
  type UploadedBinaryFile,
} from '../interfaces/menu-storage.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  CreateMenuItemDto,
  DuplicateMenuItemDto,
  ListMenuItemsQueryDto,
  MenuItemResponseDto,
  UpdateMenuItemDto,
} from './dto/menu-item.dto.js';

const menuItemInclude = {
  category: { select: { id: true, name: true } },
  variants: {
    orderBy: [{ sortOrder: 'asc' as const }, { name: 'asc' as const }],
  },
} satisfies Prisma.MenuItemInclude;

type MenuItemWithRelations = Prisma.MenuItemGetPayload<{ include: typeof menuItemInclude }>;

function toMenuItemResponse(item: MenuItemWithRelations): MenuItemResponseDto {
  return {
    id: item.id,
    businessId: item.businessId,
    categoryId: item.categoryId,
    categoryName: item.category.name,
    name: item.name,
    description: item.description,
    image: item.image,
    sku: item.sku,
    shortCode: item.shortCode,
    barcode: item.barcode,
    itemType: item.itemType,
    basePrice: formatDecimalMoney(item.basePrice),
    taxClassCode: item.taxClassCode,
    sortOrder: item.sortOrder,
    status: item.status,
    variants: item.variants.map((v) => ({
      id: v.id,
      name: v.name,
      sku: v.sku,
      price: formatDecimalMoney(v.price),
      isAvailable: v.isAvailable,
      sortOrder: v.sortOrder,
      status: v.status,
    })),
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
    @Inject(FILE_STORAGE_PORT)
    private readonly fileStorage: FileStoragePort,
  ) {}

  async create(
    dto: CreateMenuItemDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuItemResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    await this.assertCategoryBelongsToBusiness(dto.categoryId, businessId);

    const normalizedSku = dto.sku?.trim().toUpperCase() ?? null;
    const normalizedBarcode = dto.barcode?.trim() ?? null;
    await this.assertUniqueIdentifiers(businessId, normalizedSku, normalizedBarcode);

    const basePrice = parseNonNegativeDecimal(dto.basePrice, 'basePrice');

    const created = await this.prisma.menuItem.create({
      data: {
        businessId,
        categoryId: dto.categoryId,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        image: dto.image?.trim() ?? null,
        sku: normalizedSku,
        shortCode: dto.shortCode?.trim().toUpperCase() ?? null,
        barcode: normalizedBarcode,
        itemType: dto.itemType ?? MenuItemType.OTHER,
        basePrice,
        taxClassCode: dto.taxClassCode?.trim().toUpperCase() ?? null,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? MenuRecordStatus.ACTIVE,
      },
      include: menuItemInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.ITEM_CREATED',
      targetType: 'MENU_ITEM',
      targetId: created.id,
      metadata: { name: created.name, sku: created.sku },
      meta,
    });

    return toMenuItemResponse(created);
  }

  async list(
    query: ListMenuItemsQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PaginatedMenuResult<MenuItemResponseDto>> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.MenuItemWhereInput = { businessId };
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.itemType) {
      where.itemType = query.itemType;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
        { sku: { contains: term, mode: 'insensitive' } },
        { shortCode: { contains: term, mode: 'insensitive' } },
        { barcode: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.menuItem.findMany({
        where,
        include: menuItemInclude,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.menuItem.count({ where }),
    ]);

    return {
      items: items.map(toMenuItemResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getById(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuItemResponseDto> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id },
      include: menuItemInclude,
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, item.businessId, false, meta);
    return toMenuItemResponse(item);
  }

  async update(
    id: string,
    dto: UpdateMenuItemDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuItemResponseDto> {
    const existing = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (dto.categoryId !== undefined) {
      await this.assertCategoryBelongsToBusiness(dto.categoryId, existing.businessId);
    }

    const nextSku =
      dto.sku !== undefined ? (dto.sku ? dto.sku.trim().toUpperCase() : null) : undefined;
    const nextBarcode =
      dto.barcode !== undefined ? (dto.barcode ? dto.barcode.trim() : null) : undefined;

    await this.assertUniqueIdentifiers(
      existing.businessId,
      nextSku && nextSku !== existing.sku ? nextSku : null,
      nextBarcode && nextBarcode !== existing.barcode ? nextBarcode : null,
      id,
    );

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: {
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ? dto.description.trim() : null }
          : {}),
        ...(dto.image !== undefined ? { image: dto.image ? dto.image.trim() : null } : {}),
        ...(nextSku !== undefined ? { sku: nextSku } : {}),
        ...(dto.shortCode !== undefined
          ? { shortCode: dto.shortCode ? dto.shortCode.trim().toUpperCase() : null }
          : {}),
        ...(nextBarcode !== undefined ? { barcode: nextBarcode } : {}),
        ...(dto.itemType !== undefined ? { itemType: dto.itemType } : {}),
        ...(dto.basePrice !== undefined
          ? { basePrice: parseNonNegativeDecimal(dto.basePrice, 'basePrice') }
          : {}),
        ...(dto.taxClassCode !== undefined
          ? { taxClassCode: dto.taxClassCode ? dto.taxClassCode.trim().toUpperCase() : null }
          : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: menuItemInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.ITEM_UPDATED',
      targetType: 'MENU_ITEM',
      targetId: id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toMenuItemResponse(updated);
  }

  async uploadImage(
    id: string,
    file: UploadedBinaryFile | undefined,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuItemResponseDto> {
    const existing = await this.prisma.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (!file) {
      throw new BadRequestException('Image file upload is required');
    }

    const stored = await this.fileStorage.saveMenuImage(existing.businessId, id, file);
    const oldStorageKey =
      existing.imageMeta &&
      typeof existing.imageMeta === 'object' &&
      !Array.isArray(existing.imageMeta) &&
      typeof (existing.imageMeta as { storageKey?: unknown }).storageKey === 'string'
        ? (existing.imageMeta as { storageKey: string }).storageKey
        : null;

    const updated = await this.prisma.menuItem.update({
      where: { id },
      data: {
        image: stored.url,
        imageMeta: {
          storageKey: stored.storageKey,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          originalName: stored.originalName,
        },
      },
      include: menuItemInclude,
    });

    if (oldStorageKey) {
      await this.fileStorage.deleteFile(oldStorageKey);
    }

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.ITEM_IMAGE_UPLOADED',
      targetType: 'MENU_ITEM',
      targetId: id,
      metadata: { storageKey: stored.storageKey, sizeBytes: stored.sizeBytes },
      meta,
    });

    return toMenuItemResponse(updated);
  }

  async duplicate(
    id: string,
    dto: DuplicateMenuItemDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuItemResponseDto> {
    const source = await this.prisma.menuItem.findUnique({
      where: { id },
      include: {
        variants: true,
        modifierLinks: true,
        channelItems: true,
      },
    });
    if (!source) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, source.businessId, true, meta);

    const newSku = dto.newSku ? dto.newSku.trim().toUpperCase() : null;
    if (newSku) {
      await this.assertUniqueIdentifiers(source.businessId, newSku, null);
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const clonedItem = await tx.menuItem.create({
        data: {
          businessId: source.businessId,
          categoryId: source.categoryId,
          name: dto.newName?.trim() ?? `${source.name} (Copy)`,
          description: source.description,
          image: source.image,
          sku: newSku,
          shortCode: source.shortCode,
          barcode: null,
          itemType: source.itemType,
          basePrice: source.basePrice,
          taxClassCode: source.taxClassCode,
          sortOrder: source.sortOrder + 1,
          status: source.status,
        },
      });

      if (source.variants.length > 0) {
        await tx.menuItemVariant.createMany({
          data: source.variants.map((v) => ({
            businessId: source.businessId,
            menuItemId: clonedItem.id,
            name: v.name,
            sku: null,
            price: v.price,
            isAvailable: v.isAvailable,
            sortOrder: v.sortOrder,
            status: v.status,
          })),
        });
      }

      if (source.modifierLinks.length > 0) {
        await tx.menuItemModifierGroup.createMany({
          data: source.modifierLinks.map((link) => ({
            menuItemId: clonedItem.id,
            modifierGroupId: link.modifierGroupId,
            sortOrder: link.sortOrder,
          })),
        });
      }

      if (source.channelItems.length > 0) {
        await tx.menuChannelItem.createMany({
          data: source.channelItems.map((ci) => ({
            businessId: source.businessId,
            channelId: ci.channelId,
            menuItemId: clonedItem.id,
            isEnabled: ci.isEnabled,
            isAvailable: ci.isAvailable,
            price: ci.price,
          })),
        });
      }

      return tx.menuItem.findUniqueOrThrow({
        where: { id: clonedItem.id },
        include: menuItemInclude,
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: source.businessId,
      action: 'MENU.ITEM_DUPLICATED',
      targetType: 'MENU_ITEM',
      targetId: created.id,
      metadata: { sourceItemId: source.id },
      meta,
    });

    return toMenuItemResponse(created);
  }

  async delete(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.menuItem.findUnique({
      where: { id },
      include: { _count: { select: { comboItems: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (existing._count.comboItems > 0) {
      throw new ConflictException(
        'Cannot delete menu item because it is referenced by active or historical combos; deactivate it instead',
      );
    }

    await this.prisma.menuItem.delete({ where: { id } });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.ITEM_DELETED',
      targetType: 'MENU_ITEM',
      targetId: id,
      metadata: { name: existing.name },
      meta,
    });

    return { deleted: true, id };
  }

  private async assertCategoryBelongsToBusiness(
    categoryId: string,
    businessId: string,
  ): Promise<void> {
    const category = await this.prisma.menuCategory.findUnique({
      where: { id: categoryId },
      select: { id: true, businessId: true },
    });
    if (!category) {
      throw new NotFoundException('Menu category not found');
    }
    if (category.businessId !== businessId) {
      throw new BadRequestException('Category does not belong to the specified business');
    }
  }

  private async assertUniqueIdentifiers(
    businessId: string,
    sku: string | null,
    barcode: string | null,
    excludeItemId?: string,
  ): Promise<void> {
    if (sku) {
      const existingSku = await this.prisma.menuItem.findFirst({
        where: {
          businessId,
          sku,
          ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
        },
        select: { id: true },
      });
      if (existingSku) {
        throw new ConflictException(`Menu item with SKU '${sku}' already exists in this business`);
      }
    }

    if (barcode) {
      const existingBarcode = await this.prisma.menuItem.findFirst({
        where: {
          businessId,
          barcode,
          ...(excludeItemId ? { id: { not: excludeItemId } } : {}),
        },
        select: { id: true },
      });
      if (existingBarcode) {
        throw new ConflictException(
          `Menu item with barcode '${barcode}' already exists in this business`,
        );
      }
    }
  }
}
