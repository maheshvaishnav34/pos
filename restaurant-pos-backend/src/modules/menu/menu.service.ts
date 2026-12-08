import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { MenuRecordStatus } from '../../generated/prisma/client.js';
import type { RequestMetadata } from '../permissions/permissions.service.js';
import { MenuContextService } from './menu-context.service.js';

export interface MenuCatalogOverviewResponse {
  businessId: string;
  categoriesCount: number;
  activeItemsCount: number;
  variantsCount: number;
  modifierGroupsCount: number;
  combosCount: number;
  channelsCount: number;
  activeSchedulesCount: number;
  latestPublishedVersion: {
    id: string;
    versionNumber: number;
    label: string | null;
    publishedAt: Date | null;
  } | null;
}

@Injectable()
export class MenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
  ) {}

  async getCatalogOverview(
    requestedBusinessId: string | undefined,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuCatalogOverviewResponse> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      requestedBusinessId,
      false,
      meta,
    );

    const [
      categoriesCount,
      activeItemsCount,
      variantsCount,
      modifierGroupsCount,
      combosCount,
      channelsCount,
      activeSchedulesCount,
      latestPublished,
    ] = await Promise.all([
      this.prisma.menuCategory.count({
        where: { businessId, status: MenuRecordStatus.ACTIVE },
      }),
      this.prisma.menuItem.count({
        where: { businessId, status: MenuRecordStatus.ACTIVE },
      }),
      this.prisma.menuItemVariant.count({
        where: { businessId, status: MenuRecordStatus.ACTIVE },
      }),
      this.prisma.modifierGroup.count({
        where: { businessId, status: MenuRecordStatus.ACTIVE },
      }),
      this.prisma.combo.count({
        where: { businessId, status: MenuRecordStatus.ACTIVE },
      }),
      this.prisma.menuChannel.count({
        where: { businessId, isActive: true },
      }),
      this.prisma.menuSchedule.count({
        where: { businessId, isActive: true },
      }),
      this.prisma.menuVersion.findFirst({
        where: { businessId, publishedAt: { not: null } },
        orderBy: [{ versionNumber: 'desc' }],
        select: {
          id: true,
          versionNumber: true,
          label: true,
          publishedAt: true,
        },
      }),
    ]);

    return {
      businessId,
      categoriesCount,
      activeItemsCount,
      variantsCount,
      modifierGroupsCount,
      combosCount,
      channelsCount,
      activeSchedulesCount,
      latestPublishedVersion: latestPublished,
    };
  }
}
