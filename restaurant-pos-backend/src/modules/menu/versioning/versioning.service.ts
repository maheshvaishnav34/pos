import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  ComboSelectionMode,
  MenuChannelType,
  MenuItemType,
  MenuRecordStatus,
  MenuVersionStatus,
  type MenuVersion,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  CreateMenuVersionDto,
  ListMenuVersionsQueryDto,
  MenuVersionResponseDto,
  RestoreMenuVersionDto,
} from './dto/versioning.dto.js';

export interface MenuSnapshotPayload {
  capturedAt: string;
  categories: Array<{
    id: string;
    parentId: string | null;
    name: string;
    description: string | null;
    image: string | null;
    sortOrder: number;
    status: MenuRecordStatus;
  }>;
  items: Array<{
    id: string;
    categoryId: string;
    name: string;
    description: string | null;
    image: string | null;
    sku: string | null;
    shortCode: string | null;
    barcode: string | null;
    itemType: MenuItemType;
    basePrice: string;
    taxClassCode: string | null;
    sortOrder: number;
    status: MenuRecordStatus;
    variants: Array<{
      id: string;
      name: string;
      sku: string | null;
      price: string;
      isAvailable: boolean;
      sortOrder: number;
      status: MenuRecordStatus;
    }>;
  }>;
  modifierGroups: Array<{
    id: string;
    name: string;
    description: string | null;
    isMandatory: boolean;
    minSelections: number;
    maxSelections: number;
    sortOrder: number;
    status: MenuRecordStatus;
    options: Array<{
      id: string;
      name: string;
      additionalPrice: string;
      maxQuantity: number;
      isDefault: boolean;
      sortOrder: number;
      status: MenuRecordStatus;
    }>;
  }>;
  itemModifierLinks: Array<{
    menuItemId: string;
    modifierGroupId: string;
    sortOrder: number;
  }>;
  combos: Array<{
    id: string;
    name: string;
    description: string | null;
    image: string | null;
    comboPrice: string;
    sortOrder: number;
    status: MenuRecordStatus;
    items: Array<{
      id: string;
      menuItemId: string;
      variantId: string | null;
      groupName: string | null;
      selectionMode: ComboSelectionMode;
      isSelectable: boolean;
      quantity: number;
      additionalPrice: string;
      sortOrder: number;
    }>;
  }>;
  channels: Array<{
    id: string;
    channelType: MenuChannelType;
    name: string;
    code: string;
    isActive: boolean;
  }>;
}

export function summarizeSnapshot(snapshot: unknown): MenuVersionResponseDto['snapshotSummary'] {
  const s = (snapshot ?? {}) as Partial<MenuSnapshotPayload>;
  const categories = Array.isArray(s.categories) ? s.categories : [];
  const items = Array.isArray(s.items) ? s.items : [];
  const variantsCount = items.reduce(
    (sum, item) => sum + (Array.isArray(item.variants) ? item.variants.length : 0),
    0,
  );
  const modifierGroups = Array.isArray(s.modifierGroups) ? s.modifierGroups : [];
  const combos = Array.isArray(s.combos) ? s.combos : [];
  const channels = Array.isArray(s.channels) ? s.channels : [];

  return {
    categoriesCount: categories.length,
    itemsCount: items.length,
    variantsCount,
    modifierGroupsCount: modifierGroups.length,
    combosCount: combos.length,
    channelsCount: channels.length,
  };
}

export function toMenuVersionResponse(version: MenuVersion): MenuVersionResponseDto {
  return {
    id: version.id,
    businessId: version.businessId,
    versionNumber: version.versionNumber,
    label: version.label,
    changeSummary: version.changeSummary,
    status: version.status,
    publishedAt: version.publishedAt,
    snapshotSummary: summarizeSnapshot(version.snapshot),
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
  };
}

function orderCategoriesTopologically(
  categories: MenuSnapshotPayload['categories'],
): MenuSnapshotPayload['categories'] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const ordered: MenuSnapshotPayload['categories'] = [];
  const visited = new Set<string>();

  const visit = (cat: MenuSnapshotPayload['categories'][number]): void => {
    if (visited.has(cat.id)) {
      return;
    }
    if (cat.parentId && byId.has(cat.parentId)) {
      visit(byId.get(cat.parentId)!);
    }
    visited.add(cat.id);
    ordered.push(cat);
  };

  for (const cat of categories) {
    visit(cat);
  }
  return ordered;
}

@Injectable()
export class VersioningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async captureSnapshot(businessId: string): Promise<MenuSnapshotPayload> {
    const [categories, items, modifierGroups, combos, channels] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where: { businessId },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.menuItem.findMany({
        where: { businessId },
        include: {
          variants: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
          modifierLinks: { orderBy: [{ sortOrder: 'asc' }] },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.modifierGroup.findMany({
        where: { businessId },
        include: {
          options: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.combo.findMany({
        where: { businessId },
        include: {
          items: { orderBy: [{ sortOrder: 'asc' }] },
        },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.menuChannel.findMany({
        where: { businessId },
        orderBy: [{ name: 'asc' }],
      }),
    ]);

    return {
      capturedAt: new Date().toISOString(),
      categories: categories.map((c) => ({
        id: c.id,
        parentId: c.parentId,
        name: c.name,
        description: c.description,
        image: c.image,
        sortOrder: c.sortOrder,
        status: c.status,
      })),
      items: items.map((i) => ({
        id: i.id,
        categoryId: i.categoryId,
        name: i.name,
        description: i.description,
        image: i.image,
        sku: i.sku,
        shortCode: i.shortCode,
        barcode: i.barcode,
        itemType: i.itemType,
        basePrice: formatDecimalMoney(i.basePrice),
        taxClassCode: i.taxClassCode,
        sortOrder: i.sortOrder,
        status: i.status,
        variants: i.variants.map((v) => ({
          id: v.id,
          name: v.name,
          sku: v.sku,
          price: formatDecimalMoney(v.price),
          isAvailable: v.isAvailable,
          sortOrder: v.sortOrder,
          status: v.status,
        })),
      })),
      modifierGroups: modifierGroups.map((g) => ({
        id: g.id,
        name: g.name,
        description: g.description,
        isMandatory: g.isMandatory,
        minSelections: g.minSelections,
        maxSelections: g.maxSelections,
        sortOrder: g.sortOrder,
        status: g.status,
        options: g.options.map((o) => ({
          id: o.id,
          name: o.name,
          additionalPrice: formatDecimalMoney(o.additionalPrice),
          maxQuantity: o.maxQuantity,
          isDefault: o.isDefault,
          sortOrder: o.sortOrder,
          status: o.status,
        })),
      })),
      itemModifierLinks: items.flatMap((i) =>
        i.modifierLinks.map((link) => ({
          menuItemId: link.menuItemId,
          modifierGroupId: link.modifierGroupId,
          sortOrder: link.sortOrder,
        })),
      ),
      combos: combos.map((combo) => ({
        id: combo.id,
        name: combo.name,
        description: combo.description,
        image: combo.image,
        comboPrice: formatDecimalMoney(combo.comboPrice),
        sortOrder: combo.sortOrder,
        status: combo.status,
        items: combo.items.map((ci) => ({
          id: ci.id,
          menuItemId: ci.menuItemId,
          variantId: ci.variantId,
          groupName: ci.groupName,
          selectionMode: ci.selectionMode,
          isSelectable: ci.isSelectable,
          quantity: ci.quantity,
          additionalPrice: formatDecimalMoney(ci.additionalPrice),
          sortOrder: ci.sortOrder,
        })),
      })),
      channels: channels.map((ch) => ({
        id: ch.id,
        channelType: ch.channelType,
        name: ch.name,
        code: ch.code,
        isActive: ch.isActive,
      })),
    };
  }

  async createVersion(
    dto: CreateMenuVersionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
    options?: {
      status?: MenuVersionStatus;
      publishedById?: string;
      publishedAt?: Date;
    },
  ): Promise<MenuVersionResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    const snapshot = await this.captureSnapshot(businessId);
    const created = await this.prisma.$transaction(async (tx) => {
      const latest = await tx.menuVersion.findFirst({
        where: { businessId },
        orderBy: [{ versionNumber: 'desc' }],
        select: { versionNumber: true },
      });
      const nextVersion = (latest?.versionNumber ?? 0) + 1;

      return tx.menuVersion.create({
        data: {
          businessId,
          versionNumber: nextVersion,
          label: dto.label?.trim() ?? `v${nextVersion}`,
          changeSummary: dto.changeSummary?.trim() ?? null,
          status: options?.status ?? MenuVersionStatus.DRAFT,
          snapshot: snapshot as unknown as Prisma.InputJsonValue,
          createdById: actor.id,
          publishedById: options?.publishedById ?? null,
          publishedAt: options?.publishedAt ?? null,
        },
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.VERSION_CREATED',
      targetType: 'MENU_VERSION',
      targetId: created.id,
      metadata: { versionNumber: created.versionNumber, status: created.status },
      meta,
    });

    return toMenuVersionResponse(created);
  }

  async listVersions(
    query: ListMenuVersionsQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuVersionResponseDto[]> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const versions = await this.prisma.menuVersion.findMany({
      where: { businessId },
      orderBy: [{ versionNumber: 'desc' }],
    });

    return versions.map(toMenuVersionResponse);
  }

  async getVersionById(
    versionId: string,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuVersionResponseDto & { snapshot: MenuSnapshotPayload }> {
    const version = await this.prisma.menuVersion.findUnique({ where: { id: versionId } });
    if (!version) {
      throw new NotFoundException('Menu version not found');
    }

    await this.menuContext.assertBusinessAccess(actor, version.businessId, false, meta);

    return {
      ...toMenuVersionResponse(version),
      snapshot: version.snapshot as unknown as MenuSnapshotPayload,
    };
  }

  async restoreVersion(
    versionId: string,
    dto: RestoreMenuVersionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuVersionResponseDto> {
    const targetVersion = await this.prisma.menuVersion.findUnique({
      where: { id: versionId },
    });
    if (!targetVersion) {
      throw new NotFoundException('Menu version not found');
    }

    await this.menuContext.assertBusinessAccess(actor, targetVersion.businessId, true, meta);

    const businessId = targetVersion.businessId;
    const snapshot = targetVersion.snapshot as unknown as MenuSnapshotPayload;
    const orderedCategories = orderCategoriesTopologically(snapshot.categories ?? []);
    const snapshotCategoryIds = orderedCategories.map((c) => c.id);
    const snapshotItems = snapshot.items ?? [];
    const snapshotItemIds = snapshotItems.map((i) => i.id);
    const snapshotVariantIds = snapshotItems.flatMap((i) => i.variants.map((v) => v.id));
    const snapshotGroups = snapshot.modifierGroups ?? [];
    const snapshotGroupIds = snapshotGroups.map((g) => g.id);
    const snapshotCombos = snapshot.combos ?? [];

    const restoredVersion = await this.prisma.$transaction(async (tx) => {
      // Non-destructive deactivation of entities added after target snapshot.
      await tx.menuItem.updateMany({
        where: {
          businessId,
          ...(snapshotItemIds.length > 0 ? { id: { notIn: snapshotItemIds } } : {}),
        },
        data: { status: MenuRecordStatus.INACTIVE },
      });

      await tx.menuCategory.updateMany({
        where: {
          businessId,
          ...(snapshotCategoryIds.length > 0 ? { id: { notIn: snapshotCategoryIds } } : {}),
        },
        data: { status: MenuRecordStatus.INACTIVE },
      });

      // Restore categories in parent-first order.
      for (const cat of orderedCategories) {
        await tx.menuCategory.upsert({
          where: { id: cat.id },
          create: {
            id: cat.id,
            businessId,
            parentId: cat.parentId,
            name: cat.name,
            description: cat.description,
            image: cat.image,
            sortOrder: cat.sortOrder,
            status: cat.status,
          },
          update: {
            parentId: cat.parentId,
            name: cat.name,
            description: cat.description,
            image: cat.image,
            sortOrder: cat.sortOrder,
            status: cat.status,
          },
        });
      }

      // Restore modifier groups and options.
      await tx.modifierGroup.updateMany({
        where: {
          businessId,
          ...(snapshotGroupIds.length > 0 ? { id: { notIn: snapshotGroupIds } } : {}),
        },
        data: { status: MenuRecordStatus.INACTIVE },
      });

      for (const group of snapshotGroups) {
        await tx.modifierGroup.upsert({
          where: { id: group.id },
          create: {
            id: group.id,
            businessId,
            name: group.name,
            description: group.description,
            isMandatory: group.isMandatory,
            minSelections: group.minSelections,
            maxSelections: group.maxSelections,
            sortOrder: group.sortOrder,
            status: group.status,
          },
          update: {
            name: group.name,
            description: group.description,
            isMandatory: group.isMandatory,
            minSelections: group.minSelections,
            maxSelections: group.maxSelections,
            sortOrder: group.sortOrder,
            status: group.status,
          },
        });

        for (const opt of group.options) {
          await tx.modifierOption.upsert({
            where: { id: opt.id },
            create: {
              id: opt.id,
              modifierGroupId: group.id,
              name: opt.name,
              additionalPrice: parseNonNegativeDecimal(opt.additionalPrice, 'additionalPrice'),
              maxQuantity: opt.maxQuantity,
              isDefault: opt.isDefault,
              sortOrder: opt.sortOrder,
              status: opt.status,
            },
            update: {
              name: opt.name,
              additionalPrice: parseNonNegativeDecimal(opt.additionalPrice, 'additionalPrice'),
              maxQuantity: opt.maxQuantity,
              isDefault: opt.isDefault,
              sortOrder: opt.sortOrder,
              status: opt.status,
            },
          });
        }
      }

      // Restore items & variants.
      await tx.menuItemVariant.updateMany({
        where: {
          businessId,
          ...(snapshotVariantIds.length > 0 ? { id: { notIn: snapshotVariantIds } } : {}),
        },
        data: { status: MenuRecordStatus.INACTIVE },
      });

      for (const item of snapshotItems) {
        await tx.menuItem.upsert({
          where: { id: item.id },
          create: {
            id: item.id,
            businessId,
            categoryId: item.categoryId,
            name: item.name,
            description: item.description,
            image: item.image,
            sku: item.sku,
            shortCode: item.shortCode,
            barcode: item.barcode,
            itemType: item.itemType,
            basePrice: parseNonNegativeDecimal(item.basePrice, 'basePrice'),
            taxClassCode: item.taxClassCode,
            sortOrder: item.sortOrder,
            status: item.status,
          },
          update: {
            categoryId: item.categoryId,
            name: item.name,
            description: item.description,
            image: item.image,
            sku: item.sku,
            shortCode: item.shortCode,
            barcode: item.barcode,
            itemType: item.itemType,
            basePrice: parseNonNegativeDecimal(item.basePrice, 'basePrice'),
            taxClassCode: item.taxClassCode,
            sortOrder: item.sortOrder,
            status: item.status,
          },
        });

        for (const variant of item.variants) {
          await tx.menuItemVariant.upsert({
            where: { id: variant.id },
            create: {
              id: variant.id,
              businessId,
              menuItemId: item.id,
              name: variant.name,
              sku: variant.sku,
              price: parseNonNegativeDecimal(variant.price, 'price'),
              isAvailable: variant.isAvailable,
              sortOrder: variant.sortOrder,
              status: variant.status,
            },
            update: {
              name: variant.name,
              sku: variant.sku,
              price: parseNonNegativeDecimal(variant.price, 'price'),
              isAvailable: variant.isAvailable,
              sortOrder: variant.sortOrder,
              status: variant.status,
            },
          });
        }
      }

      // Restore item-modifier links for restored items.
      if (snapshotItemIds.length > 0) {
        await tx.menuItemModifierGroup.deleteMany({
          where: { menuItemId: { in: snapshotItemIds } },
        });
      }
      if ((snapshot.itemModifierLinks ?? []).length > 0) {
        await tx.menuItemModifierGroup.createMany({
          data: snapshot.itemModifierLinks.map((l) => ({
            menuItemId: l.menuItemId,
            modifierGroupId: l.modifierGroupId,
            sortOrder: l.sortOrder,
          })),
        });
      }

      // Restore combos cleanly without deleting references.
      for (const combo of snapshotCombos) {
        await tx.combo.upsert({
          where: { id: combo.id },
          create: {
            id: combo.id,
            businessId,
            name: combo.name,
            description: combo.description,
            image: combo.image,
            comboPrice: parseNonNegativeDecimal(combo.comboPrice, 'comboPrice'),
            sortOrder: combo.sortOrder,
            status: combo.status,
          },
          update: {
            name: combo.name,
            description: combo.description,
            image: combo.image,
            comboPrice: parseNonNegativeDecimal(combo.comboPrice, 'comboPrice'),
            sortOrder: combo.sortOrder,
            status: combo.status,
          },
        });
      }

      // Always append a NEW immutable version entry rather than mutating old versions.
      const latest = await tx.menuVersion.findFirst({
        where: { businessId },
        orderBy: [{ versionNumber: 'desc' }],
        select: { versionNumber: true },
      });
      const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;

      return tx.menuVersion.create({
        data: {
          businessId,
          versionNumber: nextVersionNumber,
          label: `Restored from v${targetVersion.versionNumber}`,
          changeSummary:
            dto.changeSummary?.trim() ??
            `Restored active catalog to snapshot of v${targetVersion.versionNumber}`,
          status: MenuVersionStatus.DRAFT,
          snapshot: targetVersion.snapshot as Prisma.InputJsonValue,
          createdById: actor.id,
        },
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.VERSION_RESTORED',
      targetType: 'MENU_VERSION',
      targetId: restoredVersion.id,
      metadata: {
        restoredFromVersionId: targetVersion.id,
        restoredFromVersionNumber: targetVersion.versionNumber,
        newVersionNumber: restoredVersion.versionNumber,
      },
      meta,
    });

    return toMenuVersionResponse(restoredVersion);
  }
}
