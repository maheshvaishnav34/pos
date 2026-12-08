import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { MenuRecordStatus, type MenuItemVariant } from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  CreateMenuItemVariantDto,
  UpdateMenuItemVariantDto,
  VariantResponseDto,
} from './dto/variant.dto.js';

function toVariantResponse(v: MenuItemVariant): VariantResponseDto {
  return {
    id: v.id,
    businessId: v.businessId,
    menuItemId: v.menuItemId,
    name: v.name,
    sku: v.sku,
    price: formatDecimalMoney(v.price),
    isAvailable: v.isAvailable,
    sortOrder: v.sortOrder,
    status: v.status,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  };
}

@Injectable()
export class VariantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async create(
    menuItemId: string,
    dto: CreateMenuItemVariantDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<VariantResponseDto> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      select: { id: true, businessId: true },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, item.businessId, true, meta);

    const name = dto.name.trim();
    const existingName = await this.prisma.menuItemVariant.findFirst({
      where: { menuItemId, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existingName) {
      throw new ConflictException(`Variant '${name}' already exists for this menu item`);
    }

    const normalizedSku = dto.sku ? dto.sku.trim().toUpperCase() : null;
    if (normalizedSku) {
      await this.assertUniqueVariantSku(item.businessId, normalizedSku);
    }

    const created = await this.prisma.menuItemVariant.create({
      data: {
        businessId: item.businessId,
        menuItemId,
        name,
        sku: normalizedSku,
        price: parseNonNegativeDecimal(dto.price, 'price'),
        isAvailable: dto.isAvailable ?? true,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? MenuRecordStatus.ACTIVE,
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: item.businessId,
      action: 'MENU.VARIANT_CREATED',
      targetType: 'MENU_ITEM_VARIANT',
      targetId: created.id,
      metadata: { menuItemId, name: created.name, price: formatDecimalMoney(created.price) },
      meta,
    });

    return toVariantResponse(created);
  }

  async update(
    variantId: string,
    dto: UpdateMenuItemVariantDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<VariantResponseDto> {
    const existing = await this.prisma.menuItemVariant.findUnique({
      where: { id: variantId },
    });
    if (!existing) {
      throw new NotFoundException('Menu item variant not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (dto.name !== undefined && dto.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const dupName = await this.prisma.menuItemVariant.findFirst({
        where: {
          menuItemId: existing.menuItemId,
          name: { equals: dto.name.trim(), mode: 'insensitive' },
          id: { not: variantId },
        },
        select: { id: true },
      });
      if (dupName) {
        throw new ConflictException(`Variant '${dto.name.trim()}' already exists on this item`);
      }
    }

    const nextSku =
      dto.sku !== undefined ? (dto.sku ? dto.sku.trim().toUpperCase() : null) : undefined;
    if (nextSku && nextSku !== existing.sku) {
      await this.assertUniqueVariantSku(existing.businessId, nextSku, variantId);
    }

    const updated = await this.prisma.menuItemVariant.update({
      where: { id: variantId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(nextSku !== undefined ? { sku: nextSku } : {}),
        ...(dto.price !== undefined ? { price: parseNonNegativeDecimal(dto.price, 'price') } : {}),
        ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.VARIANT_UPDATED',
      targetType: 'MENU_ITEM_VARIANT',
      targetId: variantId,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toVariantResponse(updated);
  }

  async delete(
    variantId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.menuItemVariant.findUnique({
      where: { id: variantId },
      include: { _count: { select: { comboItems: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Menu item variant not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (existing._count.comboItems > 0) {
      throw new ConflictException(
        'Cannot delete variant referenced by combos; mark unavailable or inactive instead',
      );
    }

    await this.prisma.menuItemVariant.delete({ where: { id: variantId } });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.VARIANT_DELETED',
      targetType: 'MENU_ITEM_VARIANT',
      targetId: variantId,
      metadata: { name: existing.name },
      meta,
    });

    return { deleted: true, id: variantId };
  }

  private async assertUniqueVariantSku(
    businessId: string,
    sku: string,
    excludeId?: string,
  ): Promise<void> {
    const conflict = await this.prisma.menuItemVariant.findFirst({
      where: {
        businessId,
        sku,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictException(`Variant SKU '${sku}' already exists in this business`);
    }
  }
}
