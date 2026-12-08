import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  type MenuChannel,
  type MenuChannelItem,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { MenuContextService } from '../menu-context.service.js';
import { formatDecimalMoney, parseNonNegativeDecimal } from '../pricing/decimal-money.util.js';
import type {
  CreateMenuChannelDto,
  ListMenuChannelsQueryDto,
  MenuChannelItemResponseDto,
  MenuChannelResponseDto,
  UpdateMenuChannelDto,
  UpsertChannelItemsDto,
} from './dto/channel.dto.js';

function toChannelResponse(ch: MenuChannel): MenuChannelResponseDto {
  return {
    id: ch.id,
    businessId: ch.businessId,
    channelType: ch.channelType,
    name: ch.name,
    code: ch.code,
    isActive: ch.isActive,
    config:
      ch.config && typeof ch.config === 'object' && !Array.isArray(ch.config) ? ch.config : null,
    createdAt: ch.createdAt,
    updatedAt: ch.updatedAt,
  };
}

function toChannelItemResponse(ci: MenuChannelItem): MenuChannelItemResponseDto {
  return {
    id: ci.id,
    channelId: ci.channelId,
    menuItemId: ci.menuItemId,
    isEnabled: ci.isEnabled,
    isAvailable: ci.isAvailable,
    price: ci.price !== null ? formatDecimalMoney(ci.price) : null,
    createdAt: ci.createdAt,
    updatedAt: ci.updatedAt,
  };
}

@Injectable()
export class ChannelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async create(
    dto: CreateMenuChannelDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuChannelResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );

    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.menuChannel.findUnique({
      where: { businessId_code: { businessId, code } },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Menu channel with code '${code}' already exists`);
    }

    const created = await this.prisma.menuChannel.create({
      data: {
        businessId,
        channelType: dto.channelType,
        name: dto.name.trim(),
        code,
        isActive: dto.isActive ?? true,
        ...(dto.config !== undefined
          ? {
              config: dto.config === null ? Prisma.DbNull : (dto.config as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.CHANNEL_CREATED',
      targetType: 'MENU_CHANNEL',
      targetId: created.id,
      metadata: { code: created.code, channelType: created.channelType },
      meta,
    });

    return toChannelResponse(created);
  }

  async list(
    query: ListMenuChannelsQueryDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuChannelResponseDto[]> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      query.businessId,
      false,
      meta,
    );

    const channels = await this.prisma.menuChannel.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    });

    return channels.map(toChannelResponse);
  }

  async update(
    id: string,
    dto: UpdateMenuChannelDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuChannelResponseDto> {
    const existing = await this.prisma.menuChannel.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Menu channel not found');
    }

    await this.menuContext.assertBusinessAccess(actor, existing.businessId, true, meta);

    const updated = await this.prisma.menuChannel.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.config !== undefined
          ? {
              config: dto.config === null ? Prisma.DbNull : (dto.config as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: existing.businessId,
      action: 'MENU.CHANNEL_UPDATED',
      targetType: 'MENU_CHANNEL',
      targetId: id,
      metadata: { updatedFields: Object.keys(dto) },
      meta,
    });

    return toChannelResponse(updated);
  }

  async upsertChannelItems(
    channelId: string,
    dto: UpsertChannelItemsDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuChannelItemResponseDto[]> {
    const channel = await this.prisma.menuChannel.findUnique({ where: { id: channelId } });
    if (!channel) {
      throw new NotFoundException('Menu channel not found');
    }

    await this.menuContext.assertBusinessAccess(actor, channel.businessId, true, meta);

    const uniqueItemIds = Array.from(new Set(dto.items.map((i) => i.menuItemId)));
    const foundItems = await this.prisma.menuItem.findMany({
      where: { id: { in: uniqueItemIds }, businessId: channel.businessId },
      select: { id: true },
    });
    if (foundItems.length !== uniqueItemIds.length) {
      throw new BadRequestException(
        'One or more menu items do not exist or belong to another business',
      );
    }

    const results = await this.prisma.$transaction(async (tx) => {
      const saved: MenuChannelItem[] = [];
      for (const entry of dto.items) {
        const price =
          entry.price !== undefined
            ? entry.price === null
              ? null
              : parseNonNegativeDecimal(entry.price, 'price')
            : undefined;

        const upserted = await tx.menuChannelItem.upsert({
          where: {
            channelId_menuItemId: {
              channelId,
              menuItemId: entry.menuItemId,
            },
          },
          update: {
            ...(entry.isEnabled !== undefined ? { isEnabled: entry.isEnabled } : {}),
            ...(entry.isAvailable !== undefined ? { isAvailable: entry.isAvailable } : {}),
            ...(price !== undefined ? { price } : {}),
          },
          create: {
            businessId: channel.businessId,
            channelId,
            menuItemId: entry.menuItemId,
            isEnabled: entry.isEnabled ?? true,
            isAvailable: entry.isAvailable ?? true,
            price: price ?? null,
          },
        });
        saved.push(upserted);
      }
      return saved;
    });

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: channel.businessId,
      action: 'MENU.CHANNEL_ITEMS_UPDATED',
      targetType: 'MENU_CHANNEL',
      targetId: channelId,
      metadata: { itemCount: results.length },
      meta,
    });

    return results.map(toChannelItemResponse);
  }
}
