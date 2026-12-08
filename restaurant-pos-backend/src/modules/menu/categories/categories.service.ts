import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { MenuRecordStatus, type Prisma } from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { PaginatedMenuResult } from '../interfaces/menu-common.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import type {
  CreateMenuCategoryDto,
  DeleteMenuCategoryQueryDto,
  DuplicateMenuCategoryDto,
  ListMenuCategoriesQueryDto,
  MenuCategoryResponseDto,
  ReorderMenuCategoriesDto,
  UpdateMenuCategoryDto,
} from './dto/category.dto.js';

const categoryInclude = {
  _count: {
    select: {
      items: true,
      children: true,
    },
  },
} satisfies Prisma.MenuCategoryInclude;

type CategoryWithCounts = Prisma.MenuCategoryGetPayload<{ include: typeof categoryInclude }>;

function toCategoryResponse(cat: CategoryWithCounts): MenuCategoryResponseDto {
  return {
    id: cat.id,
    businessId: cat.businessId,
    parentId: cat.parentId,
    name: cat.name,
    description: cat.description,
    image: cat.image,
    sortOrder: cat.sortOrder,
    status: cat.status,
    itemsCount: cat._count.items,
    childrenCount: cat._count.children,
    createdAt: cat.createdAt,
    updatedAt: cat.updatedAt,
  };
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async create(
    dto: CreateMenuCategoryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuCategoryResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    if (dto.parentId) {
      await this.assertValidParent(businessId, dto.parentId);
    }

    const name = dto.name.trim();
    const duplicateName = await this.prisma.menuCategory.findFirst({
      where: {
        businessId,
        parentId: dto.parentId ?? null,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicateName) {
      throw new ConflictException(`Category '${name}' already exists at this hierarchy level`);
    }

    const created = await this.prisma.menuCategory.create({
      data: {
        businessId,
        parentId: dto.parentId ?? null,
        name,
        description: dto.description?.trim() ?? null,
        image: dto.image?.trim() ?? null,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? MenuRecordStatus.ACTIVE,
      },
      include: categoryInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.CATEGORY_CREATED',
      targetType: 'MENU_CATEGORY',
      targetId: created.id,
      metadata: { name: created.name, parentId: created.parentId },
      meta,
    });

    return toCategoryResponse(created);
  }

  async list(
    query: ListMenuCategoriesQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PaginatedMenuResult<MenuCategoryResponseDto>> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: Prisma.MenuCategoryWhereInput = { businessId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.rootOnly === true) {
      where.parentId = null;
    } else if (query.parentId) {
      where.parentId = query.parentId;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [categories, total] = await Promise.all([
      this.prisma.menuCategory.findMany({
        where,
        include: categoryInclude,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.menuCategory.count({ where }),
    ]);

    return {
      items: categories.map(toCategoryResponse),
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
  ): Promise<MenuCategoryResponseDto> {
    const existing = await this.prisma.menuCategory.findUnique({
      where: { id },
      include: categoryInclude,
    });
    if (!existing) {
      throw new NotFoundException('Menu category not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, false, meta);
    return toCategoryResponse(existing);
  }

  async update(
    id: string,
    dto: UpdateMenuCategoryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuCategoryResponseDto> {
    const existing = await this.prisma.menuCategory.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Menu category not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (dto.parentId !== undefined && dto.parentId !== null) {
      if (dto.parentId === id) {
        throw new BadRequestException('A category cannot be its own parent');
      }
      await this.assertValidParent(existing.businessId, dto.parentId);
      await this.assertNoCircularHierarchy(existing.businessId, id, dto.parentId);
    }

    const updated = await this.prisma.menuCategory.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ? dto.description.trim() : null }
          : {}),
        ...(dto.image !== undefined ? { image: dto.image ? dto.image.trim() : null } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: categoryInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.CATEGORY_UPDATED',
      targetType: 'MENU_CATEGORY',
      targetId: updated.id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toCategoryResponse(updated);
  }

  async reorder(
    dto: ReorderMenuCategoriesDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ updatedCount: number }> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    const ids = Array.from(new Set(dto.items.map((item) => item.categoryId)));
    const found = await this.prisma.menuCategory.findMany({
      where: { id: { in: ids }, businessId },
      select: { id: true },
    });

    if (found.length !== ids.length) {
      throw new BadRequestException(
        'One or more categories do not exist or do not belong to the business',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.items) {
        await tx.menuCategory.update({
          where: { id: item.categoryId },
          data: { sortOrder: item.sortOrder },
        });
      }
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.CATEGORIES_REORDERED',
      targetType: 'MENU_CATEGORY',
      targetId: businessId,
      metadata: { count: dto.items.length },
      meta,
    });

    return { updatedCount: dto.items.length };
  }

  async duplicate(
    id: string,
    dto: DuplicateMenuCategoryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuCategoryResponseDto> {
    const existing = await this.prisma.menuCategory.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) {
      throw new NotFoundException('Menu category not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    const copyName = `${existing.name} (Copy)`;
    const existingCopy = await this.prisma.menuCategory.findFirst({
      where: {
        businessId: existing.businessId,
        parentId: existing.parentId,
        name: { equals: copyName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    const finalName = existingCopy ? `${existing.name} (Copy ${Date.now() % 10000})` : copyName;

    const duplicated = await this.prisma.$transaction(async (tx) => {
      const cat = await tx.menuCategory.create({
        data: {
          businessId: existing.businessId,
          parentId: existing.parentId,
          name: finalName,
          description: existing.description,
          image: existing.image,
          sortOrder: existing.sortOrder + 1,
          status: existing.status,
        },
      });

      if (dto.includeItems) {
        for (const item of existing.items) {
          await tx.menuItem.create({
            data: {
              businessId: existing.businessId,
              categoryId: cat.id,
              name: `${item.name} (Copy)`,
              description: item.description,
              image: item.image,
              shortCode: item.shortCode,
              sku: null,
              barcode: null,
              itemType: item.itemType,
              basePrice: item.basePrice,
              taxClassCode: item.taxClassCode,
              sortOrder: item.sortOrder,
              status: item.status,
            },
          });
        }
      }

      return tx.menuCategory.findUniqueOrThrow({
        where: { id: cat.id },
        include: categoryInclude,
      });
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.CATEGORY_DUPLICATED',
      targetType: 'MENU_CATEGORY',
      targetId: duplicated.id,
      metadata: { sourceCategoryId: existing.id, includeItems: Boolean(dto.includeItems) },
      meta,
    });

    return toCategoryResponse(duplicated);
  }

  async delete(
    id: string,
    query: DeleteMenuCategoryQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<{ deleted: true; id: string }> {
    const existing = await this.prisma.menuCategory.findUnique({
      where: { id },
      include: categoryInclude,
    });
    if (!existing) {
      throw new NotFoundException('Menu category not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    if (existing._count.children > 0) {
      throw new ConflictException(
        'Cannot delete category while child subcategories exist; delete or re-parent child categories first',
      );
    }

    if (existing._count.items > 0) {
      if (!query.moveItemsToCategoryId) {
        throw new ConflictException(
          'Cannot delete category with dependent menu items unless moveItemsToCategoryId is provided',
        );
      }

      if (query.moveItemsToCategoryId === id) {
        throw new BadRequestException(
          'Target reassignment category cannot be the category being deleted',
        );
      }

      const targetCategory = await this.prisma.menuCategory.findUnique({
        where: { id: query.moveItemsToCategoryId },
        select: { id: true, businessId: true },
      });
      if (!targetCategory || targetCategory.businessId !== existing.businessId) {
        throw new BadRequestException('moveItemsToCategoryId does not belong to the same business');
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.menuItem.updateMany({
          where: { categoryId: id, businessId: existing.businessId },
          data: { categoryId: targetCategory.id },
        });
        await tx.menuCategory.delete({ where: { id } });
      });
    } else {
      await this.prisma.menuCategory.delete({ where: { id } });
    }

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.CATEGORY_DELETED',
      targetType: 'MENU_CATEGORY',
      targetId: id,
      metadata: { movedItemsTo: query.moveItemsToCategoryId ?? null },
      meta,
    });

    return { deleted: true, id };
  }

  private async assertValidParent(businessId: string, parentId: string): Promise<void> {
    const parent = await this.prisma.menuCategory.findUnique({
      where: { id: parentId },
      select: { id: true, businessId: true },
    });
    if (!parent) {
      throw new NotFoundException('Parent category not found');
    }
    if (parent.businessId !== businessId) {
      throw new BadRequestException('Parent category does not belong to the specified business');
    }
  }

  private async assertNoCircularHierarchy(
    businessId: string,
    categoryId: string,
    proposedParentId: string,
  ): Promise<void> {
    const allCategories = await this.prisma.menuCategory.findMany({
      where: { businessId },
      select: { id: true, parentId: true },
    });

    const parentMap = new Map<string, string | null>(allCategories.map((c) => [c.id, c.parentId]));

    const visited = new Set<string>();
    let cursor: string | null | undefined = proposedParentId;

    while (cursor) {
      if (cursor === categoryId) {
        throw new BadRequestException(
          'Circular category hierarchy detected: proposed parent is a descendant of this category',
        );
      }
      if (visited.has(cursor)) {
        throw new BadRequestException('Circular category hierarchy detected in ancestor chain');
      }
      visited.add(cursor);
      cursor = parentMap.get(cursor);
    }
  }
}
