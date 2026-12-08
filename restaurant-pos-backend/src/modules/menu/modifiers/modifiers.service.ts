import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuRecordStatus,
  type ModifierOption,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type { PaginatedMenuResult } from '../interfaces/menu-common.interface.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  AssignItemModifierGroupsDto,
  CreateModifierGroupDto,
  CreateModifierOptionDto,
  ListModifierGroupsQueryDto,
  ModifierGroupResponseDto,
  ModifierOptionResponseDto,
  UpdateModifierGroupDto,
  UpdateModifierOptionDto,
} from './dto/modifier.dto.js';

const groupWithOptionsInclude = {
  options: {
    orderBy: [{ sortOrder: 'asc' as const }, { name: 'asc' as const }],
  },
} satisfies Prisma.ModifierGroupInclude;

type GroupWithOptions = Prisma.ModifierGroupGetPayload<{
  include: typeof groupWithOptionsInclude;
}>;

function toOptionResponse(opt: ModifierOption): ModifierOptionResponseDto {
  return {
    id: opt.id,
    modifierGroupId: opt.modifierGroupId,
    name: opt.name,
    additionalPrice: formatDecimalMoney(opt.additionalPrice),
    maxQuantity: opt.maxQuantity,
    isDefault: opt.isDefault,
    sortOrder: opt.sortOrder,
    status: opt.status,
    createdAt: opt.createdAt,
    updatedAt: opt.updatedAt,
  };
}

function toGroupResponse(group: GroupWithOptions): ModifierGroupResponseDto {
  return {
    id: group.id,
    businessId: group.businessId,
    name: group.name,
    description: group.description,
    isMandatory: group.isMandatory,
    minSelections: group.minSelections,
    maxSelections: group.maxSelections,
    sortOrder: group.sortOrder,
    status: group.status,
    options: group.options.map(toOptionResponse),
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
}

function assertValidGroupSelectionConstraints(
  isMandatory: boolean,
  minSelections: number,
  maxSelections: number,
): void {
  if (minSelections < 0 || maxSelections < 1) {
    throw new BadRequestException('minSelections must be >= 0 and maxSelections must be >= 1');
  }
  if (minSelections > maxSelections) {
    throw new BadRequestException('minSelections cannot exceed maxSelections');
  }
  if (isMandatory && minSelections < 1) {
    throw new BadRequestException(
      'Mandatory modifier groups must require at least 1 selection (minSelections >= 1)',
    );
  }
}

export interface ModifierSelectionEntry {
  optionId: string;
  quantity: number;
}

@Injectable()
export class ModifiersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async createGroup(
    dto: CreateModifierGroupDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ModifierGroupResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    const isMandatory = dto.isMandatory ?? false;
    const minSelections = dto.minSelections ?? (isMandatory ? 1 : 0);
    const maxSelections = dto.maxSelections ?? Math.max(1, minSelections);
    assertValidGroupSelectionConstraints(isMandatory, minSelections, maxSelections);

    const created = await this.prisma.modifierGroup.create({
      data: {
        businessId,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? null,
        isMandatory,
        minSelections,
        maxSelections,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? MenuRecordStatus.ACTIVE,
      },
      include: groupWithOptionsInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.MODIFIER_GROUP_CREATED',
      targetType: 'MODIFIER_GROUP',
      targetId: created.id,
      metadata: { name: created.name, isMandatory },
      meta,
    });

    return toGroupResponse(created);
  }

  async listGroups(
    query: ListModifierGroupsQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<PaginatedMenuResult<ModifierGroupResponseDto>> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.ModifierGroupWhereInput = { businessId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [groups, total] = await Promise.all([
      this.prisma.modifierGroup.findMany({
        where,
        include: groupWithOptionsInclude,
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.modifierGroup.count({ where }),
    ]);

    return {
      items: groups.map(toGroupResponse),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async updateGroup(
    id: string,
    dto: UpdateModifierGroupDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ModifierGroupResponseDto> {
    const existing = await this.prisma.modifierGroup.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Modifier group not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    const isMandatory = dto.isMandatory ?? existing.isMandatory;
    const minSelections = dto.minSelections ?? existing.minSelections;
    const maxSelections = dto.maxSelections ?? existing.maxSelections;
    assertValidGroupSelectionConstraints(isMandatory, minSelections, maxSelections);

    const updated = await this.prisma.modifierGroup.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description ? dto.description.trim() : null }
          : {}),
        ...(dto.isMandatory !== undefined ? { isMandatory: dto.isMandatory } : {}),
        ...(dto.minSelections !== undefined ? { minSelections: dto.minSelections } : {}),
        ...(dto.maxSelections !== undefined ? { maxSelections: dto.maxSelections } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: groupWithOptionsInclude,
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.MODIFIER_GROUP_UPDATED',
      targetType: 'MODIFIER_GROUP',
      targetId: id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toGroupResponse(updated);
  }

  async addOption(
    groupId: string,
    dto: CreateModifierOptionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ModifierOptionResponseDto> {
    const group = await this.prisma.modifierGroup.findUnique({ where: { id: groupId } });
    if (!group) {
      throw new NotFoundException('Modifier group not found');
    }

    await this.menuContext.assertBusinessAccess(actor, group.businessId, true, meta);

    const name = dto.name.trim();
    const dup = await this.prisma.modifierOption.findFirst({
      where: {
        modifierGroupId: groupId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (dup) {
      throw new ConflictException(`Modifier option '${name}' already exists in this group`);
    }

    const option = await this.prisma.modifierOption.create({
      data: {
        modifierGroupId: groupId,
        name,
        additionalPrice: parseNonNegativeDecimal(dto.additionalPrice ?? '0', 'additionalPrice'),
        maxQuantity: dto.maxQuantity ?? 1,
        isDefault: dto.isDefault ?? false,
        sortOrder: dto.sortOrder ?? 0,
        status: dto.status ?? MenuRecordStatus.ACTIVE,
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: group.businessId,
      action: 'MENU.MODIFIER_OPTION_CREATED',
      targetType: 'MODIFIER_OPTION',
      targetId: option.id,
      metadata: { modifierGroupId: groupId, name: option.name },
      meta,
    });

    return toOptionResponse(option);
  }

  async updateOption(
    optionId: string,
    dto: UpdateModifierOptionDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ModifierOptionResponseDto> {
    const existing = await this.prisma.modifierOption.findUnique({
      where: { id: optionId },
      include: { modifierGroup: { select: { businessId: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Modifier option not found');
    }

    await this.menuContext.assertBusinessAccess(
      actor,
      existing.modifierGroup.businessId,
      true,
      meta,
    );

    const updated = await this.prisma.modifierOption.update({
      where: { id: optionId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.additionalPrice !== undefined
          ? {
              additionalPrice: parseNonNegativeDecimal(dto.additionalPrice, 'additionalPrice'),
            }
          : {}),
        ...(dto.maxQuantity !== undefined ? { maxQuantity: dto.maxQuantity } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.modifierGroup.businessId,
      action: 'MENU.MODIFIER_OPTION_UPDATED',
      targetType: 'MODIFIER_OPTION',
      targetId: optionId,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toOptionResponse(updated);
  }

  async assignGroupsToItem(
    menuItemId: string,
    dto: AssignItemModifierGroupsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<ModifierGroupResponseDto[]> {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      select: { id: true, businessId: true },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    await this.menuContext.assertBusinessAccess(actor, item.businessId, true, meta);

    const uniqueGroupIds = Array.from(new Set(dto.groups.map((g) => g.modifierGroupId)));
    if (uniqueGroupIds.length > 0) {
      const groups = await this.prisma.modifierGroup.findMany({
        where: { id: { in: uniqueGroupIds }, businessId: item.businessId },
        select: { id: true },
      });
      if (groups.length !== uniqueGroupIds.length) {
        throw new BadRequestException(
          'One or more modifier groups do not exist or belong to another business',
        );
      }
    }

    const deduped = new Map<string, number>();
    for (const entry of dto.groups) {
      if (!deduped.has(entry.modifierGroupId)) {
        deduped.set(entry.modifierGroupId, entry.sortOrder ?? 0);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.menuItemModifierGroup.deleteMany({ where: { menuItemId } });
      if (deduped.size > 0) {
        await tx.menuItemModifierGroup.createMany({
          data: Array.from(deduped.entries()).map(([modifierGroupId, sortOrder]) => ({
            menuItemId,
            modifierGroupId,
            sortOrder,
          })),
        });
      }
    });

    const assignedLinks = await this.prisma.menuItemModifierGroup.findMany({
      where: { menuItemId },
      include: {
        modifierGroup: {
          include: groupWithOptionsInclude,
        },
      },
      orderBy: { sortOrder: 'asc' },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: item.businessId,
      action: 'MENU.ITEM_MODIFIERS_ASSIGNED',
      targetType: 'MENU_ITEM',
      targetId: menuItemId,
      metadata: { groupCount: deduped.size },
      meta,
    });

    return assignedLinks.map((link) => toGroupResponse(link.modifierGroup));
  }

  validateSelectionRules(
    group: Pick<
      ModifierGroupResponseDto,
      'id' | 'name' | 'isMandatory' | 'minSelections' | 'maxSelections' | 'options'
    >,
    selections: ModifierSelectionEntry[],
  ): { valid: true; totalQuantity: number } {
    const optionById = new Map(group.options.map((opt) => [opt.id, opt]));
    let totalQuantity = 0;

    for (const sel of selections) {
      const option = optionById.get(sel.optionId);
      if (!option || option.status !== MenuRecordStatus.ACTIVE) {
        throw new BadRequestException(
          `Selected modifier option ${sel.optionId} is invalid or inactive for group '${group.name}'`,
        );
      }
      if (sel.quantity < 1 || !Number.isInteger(sel.quantity)) {
        throw new BadRequestException('Modifier option quantity must be a positive integer');
      }
      if (sel.quantity > option.maxQuantity) {
        throw new BadRequestException(
          `Modifier option '${option.name}' allows at most ${option.maxQuantity} per selection`,
        );
      }
      totalQuantity += sel.quantity;
    }

    const effectiveMin = group.isMandatory ? Math.max(1, group.minSelections) : group.minSelections;
    if (totalQuantity < effectiveMin) {
      throw new BadRequestException(
        `Modifier group '${group.name}' requires at least ${effectiveMin} selection(s)`,
      );
    }

    if (totalQuantity > group.maxSelections) {
      throw new BadRequestException(
        `Modifier group '${group.name}' allows at most ${group.maxSelections} selection(s)`,
      );
    }

    return { valid: true, totalQuantity };
  }
}
