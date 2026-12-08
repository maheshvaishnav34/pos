import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  MenuPublishOutletStatus,
  MenuPublishStatus,
  MenuRecordStatus,
  MenuVersionStatus,
  OutletStatus,
  type MenuVersion,
  type Outlet,
  type Prisma,
} from '../../../generated/prisma/client.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import { MenuContextService } from '../menu-context.service.js';
import {
  MenuPublishMergePolicy,
  type ExecuteMenuPublishDto,
  type MenuPublishJobResponseDto,
  type MenuPublishPreviewResponseDto,
  type PreviewMenuPublishDto,
  type RetryMenuPublishDto,
} from './dto/versioning.dto.js';
import { type MenuSnapshotPayload, VersioningService } from './versioning.service.js';

@Injectable()
export class MenuPublishService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly menuContext: MenuContextService,
    private readonly versioningService: VersioningService,
  ) {}

  async previewPublish(
    dto: PreviewMenuPublishDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuPublishPreviewResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );
    const mergePolicy = dto.mergePolicy ?? MenuPublishMergePolicy.PRESERVE_OVERRIDES;

    const outlets = await this.resolveTargetOutlets(businessId, dto.outletIds);
    let version: MenuVersion | null = null;
    let categoriesCount: number;
    let itemsCount: number;

    if (dto.versionId) {
      version = await this.prisma.menuVersion.findUnique({ where: { id: dto.versionId } });
      if (!version || version.businessId !== businessId) {
        throw new NotFoundException('Menu version not found for this business');
      }
      const snap = version.snapshot as unknown as MenuSnapshotPayload;
      categoriesCount = (snap.categories ?? []).filter(
        (c) => c.status === MenuRecordStatus.ACTIVE,
      ).length;
      itemsCount = (snap.items ?? []).filter((i) => i.status === MenuRecordStatus.ACTIVE).length;
    } else {
      const [catCount, itemCount] = await Promise.all([
        this.prisma.menuCategory.count({
          where: { businessId, status: MenuRecordStatus.ACTIVE },
        }),
        this.prisma.menuItem.count({
          where: { businessId, status: MenuRecordStatus.ACTIVE },
        }),
      ]);
      categoriesCount = catCount;
      itemsCount = itemCount;
    }

    const existingMenus = await this.prisma.outletMenu.findMany({
      where: { outletId: { in: outlets.map((o) => o.id) } },
      include: {
        items: {
          where: { isCustomized: true },
          select: { id: true, menuItemId: true },
        },
      },
    });
    const outletMenuByOutletId = new Map(existingMenus.map((om) => [om.outletId, om]));

    const previewOutlets = outlets.map((outlet) => {
      const om = outletMenuByOutletId.get(outlet.id);
      const customizedCount = om?.items.length ?? 0;
      const isEligible = outlet.status === OutletStatus.ACTIVE;

      let willApplyCount: number;
      let willPreserveOverridesCount = 0;
      let willOverwriteOverridesCount = 0;

      if (mergePolicy === MenuPublishMergePolicy.PRESERVE_OVERRIDES) {
        willPreserveOverridesCount = customizedCount;
        willApplyCount = Math.max(0, itemsCount - customizedCount);
      } else {
        willOverwriteOverridesCount = customizedCount;
        willApplyCount = itemsCount;
      }

      return {
        outletId: outlet.id,
        outletName: outlet.name,
        outletCode: outlet.code,
        outletStatus: outlet.status,
        customizedItemsCount: customizedCount,
        willApplyCount,
        willPreserveOverridesCount,
        willOverwriteOverridesCount,
        eligibleForPublish: isEligible,
        warning: isEligible
          ? null
          : `Outlet status is ${outlet.status}; publishing will fail until outlet is ACTIVE`,
      };
    });

    return {
      businessId,
      versionId: version?.id ?? null,
      versionNumber: version?.versionNumber ?? null,
      mergePolicy,
      catalogCounts: {
        categoriesCount,
        itemsCount,
      },
      outlets: previewOutlets,
    };
  }

  async executePublish(
    dto: ExecuteMenuPublishDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuPublishJobResponseDto> {
    const businessId = await this.menuContext.resolveBusinessIdForActor(
      actor,
      dto.businessId,
      true,
      meta,
    );
    const mergePolicy = dto.mergePolicy ?? MenuPublishMergePolicy.PRESERVE_OVERRIDES;
    const targetOutlets = await this.resolveTargetOutlets(businessId, dto.outletIds);
    const now = new Date();

    let version: MenuVersion;
    if (dto.versionId) {
      const existingVersion = await this.prisma.menuVersion.findUnique({
        where: { id: dto.versionId },
      });
      if (!existingVersion || existingVersion.businessId !== businessId) {
        throw new NotFoundException('Menu version not found for this business');
      }
      if (existingVersion.status === MenuVersionStatus.DRAFT) {
        version = await this.prisma.menuVersion.update({
          where: { id: existingVersion.id },
          data: {
            status: MenuVersionStatus.PUBLISHED,
            publishedById: actor.id,
            publishedAt: now,
          },
        });
      } else {
        version = existingVersion;
      }
    } else {
      const snapshot = await this.versioningService.captureSnapshot(businessId);
      version = await this.prisma.$transaction(async (tx) => {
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
            label: dto.label?.trim() ?? `Published v${nextVersionNumber}`,
            changeSummary: dto.changeSummary?.trim() ?? null,
            status: MenuVersionStatus.PUBLISHED,
            snapshot: snapshot as unknown as Prisma.InputJsonValue,
            createdById: actor.id,
            publishedById: actor.id,
            publishedAt: now,
          },
        });
      });
    }

    const job = await this.prisma.menuPublishJob.create({
      data: {
        businessId,
        versionId: version.id,
        mergePolicy,
        status: MenuPublishStatus.IN_PROGRESS,
        totalOutlets: targetOutlets.length,
        createdById: actor.id,
      },
    });

    const snapshot = version.snapshot as unknown as MenuSnapshotPayload;
    for (const outlet of targetOutlets) {
      await this.publishToSingleOutlet({
        publishJobId: job.id,
        businessId,
        versionId: version.id,
        snapshot,
        outlet,
        mergePolicy,
      });
    }

    const finalized = await this.recomputeJobSummary(job.id);

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId,
      action: 'MENU.PUBLISHED_TO_OUTLETS',
      targetType: 'MENU_PUBLISH_JOB',
      targetId: job.id,
      metadata: {
        versionId: version.id,
        versionNumber: version.versionNumber,
        mergePolicy,
        totalOutlets: finalized.totalOutlets,
        successCount: finalized.successCount,
        failedCount: finalized.failedCount,
        status: finalized.status,
      },
      meta,
    });

    return finalized;
  }

  async retryPublish(
    jobId: string,
    dto: RetryMenuPublishDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<MenuPublishJobResponseDto> {
    const job = await this.prisma.menuPublishJob.findUnique({
      where: { id: jobId },
      include: {
        version: true,
        outletResults: {
          include: {
            outlet: true,
          },
        },
      },
    });
    if (!job) {
      throw new NotFoundException('Menu publish job not found');
    }

    await this.menuContext.assertBusinessAccess(actor, job.businessId, true, meta);

    const filterSet = dto.outletIds ? new Set(dto.outletIds) : null;
    const toRetry = job.outletResults.filter(
      (r) =>
        r.status === MenuPublishOutletStatus.FAILED && (!filterSet || filterSet.has(r.outletId)),
    );

    if (toRetry.length === 0) {
      throw new BadRequestException('No failed outlet publish results available to retry');
    }

    const snapshot = job.version.snapshot as unknown as MenuSnapshotPayload;
    const mergePolicy =
      job.mergePolicy === String(MenuPublishMergePolicy.OVERWRITE_ALL)
        ? MenuPublishMergePolicy.OVERWRITE_ALL
        : MenuPublishMergePolicy.PRESERVE_OVERRIDES;

    for (const row of toRetry) {
      await this.publishToSingleOutlet({
        publishJobId: job.id,
        businessId: job.businessId,
        versionId: job.versionId,
        snapshot,
        outlet: row.outlet,
        mergePolicy,
      });
    }

    const finalized = await this.recomputeJobSummary(job.id);

    await this.menuContext.logAudit({
      actorUserId: actor.id,
      businessId: job.businessId,
      action: 'MENU.PUBLISH_JOB_RETRIED',
      targetType: 'MENU_PUBLISH_JOB',
      targetId: job.id,
      metadata: {
        retriedOutlets: toRetry.length,
        successCount: finalized.successCount,
        failedCount: finalized.failedCount,
        status: finalized.status,
      },
      meta,
    });

    return finalized;
  }

  private async resolveTargetOutlets(
    businessId: string,
    outletIds: string[] | undefined,
  ): Promise<Outlet[]> {
    if (outletIds && outletIds.length > 0) {
      const outlets = await this.prisma.outlet.findMany({
        where: {
          businessId,
          id: { in: outletIds },
        },
        orderBy: [{ name: 'asc' }],
      });
      if (outlets.length !== outletIds.length) {
        throw new BadRequestException(
          'One or more target outlets do not exist or belong to a different business',
        );
      }
      return outlets;
    }

    const activeOutlets = await this.prisma.outlet.findMany({
      where: { businessId, status: OutletStatus.ACTIVE },
      orderBy: [{ name: 'asc' }],
    });
    if (activeOutlets.length === 0) {
      throw new BadRequestException('No active outlets found for this business');
    }
    return activeOutlets;
  }

  private async publishToSingleOutlet(input: {
    publishJobId: string;
    businessId: string;
    versionId: string;
    snapshot: MenuSnapshotPayload;
    outlet: Outlet;
    mergePolicy: MenuPublishMergePolicy;
  }): Promise<void> {
    const { publishJobId, businessId, versionId, snapshot, outlet, mergePolicy } = input;
    const attemptedAt = new Date();

    try {
      if (outlet.status !== OutletStatus.ACTIVE) {
        throw new Error(`Outlet '${outlet.name}' is not ACTIVE (status: ${outlet.status})`);
      }

      const activeCategories = (snapshot.categories ?? []).filter(
        (c) => c.status === MenuRecordStatus.ACTIVE,
      );
      const activeItems = (snapshot.items ?? []).filter(
        (i) => i.status === MenuRecordStatus.ACTIVE,
      );

      let appliedCount = 0;
      let skippedOverrideCount = 0;

      await this.prisma.$transaction(async (tx) => {
        const outletMenu = await tx.outletMenu.upsert({
          where: { outletId: outlet.id },
          create: {
            businessId,
            outletId: outlet.id,
            name: `${outlet.name} Menu`,
            useBusinessDefault: true,
            lastPublishedVersionId: versionId,
            lastPublishedAt: attemptedAt,
          },
          update: {
            lastPublishedVersionId: versionId,
            lastPublishedAt: attemptedAt,
          },
        });

        for (const cat of activeCategories) {
          const existingCat = await tx.outletMenuCategory.findUnique({
            where: {
              outletMenuId_categoryId: {
                outletMenuId: outletMenu.id,
                categoryId: cat.id,
              },
            },
          });

          if (!existingCat) {
            await tx.outletMenuCategory.create({
              data: {
                outletMenuId: outletMenu.id,
                categoryId: cat.id,
                isEnabled: true,
                sortOrderOverride: null,
              },
            });
          } else if (mergePolicy === MenuPublishMergePolicy.OVERWRITE_ALL) {
            await tx.outletMenuCategory.update({
              where: { id: existingCat.id },
              data: {
                isEnabled: true,
                sortOrderOverride: null,
              },
            });
          }
        }

        const existingItems = await tx.outletMenuItem.findMany({
          where: { outletId: outlet.id },
        });
        const existingItemByMenuItemId = new Map(existingItems.map((ei) => [ei.menuItemId, ei]));

        for (const item of activeItems) {
          const existingOverride = existingItemByMenuItemId.get(item.id);
          if (
            existingOverride?.isCustomized &&
            mergePolicy === MenuPublishMergePolicy.PRESERVE_OVERRIDES
          ) {
            skippedOverrideCount += 1;
            continue;
          }

          if (existingOverride) {
            await tx.outletMenuItem.update({
              where: { id: existingOverride.id },
              data: {
                isEnabled: true,
                isAvailable: true,
                customPrice: null,
                isCustomized: false,
              },
            });
          } else {
            await tx.outletMenuItem.create({
              data: {
                outletMenuId: outletMenu.id,
                outletId: outlet.id,
                menuItemId: item.id,
                isEnabled: true,
                isAvailable: true,
                customPrice: null,
                isCustomized: false,
              },
            });
          }
          appliedCount += 1;
        }
      });

      await this.prisma.menuPublishOutletResult.upsert({
        where: {
          publishJobId_outletId: {
            publishJobId,
            outletId: outlet.id,
          },
        },
        create: {
          publishJobId,
          outletId: outlet.id,
          status: MenuPublishOutletStatus.SUCCESS,
          appliedCount,
          skippedOverrideCount,
          errorMessage: null,
          attemptedAt,
        },
        update: {
          status: MenuPublishOutletStatus.SUCCESS,
          appliedCount,
          skippedOverrideCount,
          errorMessage: null,
          attemptedAt,
        },
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message.slice(0, 490) : 'Outlet publish failed';

      await this.prisma.menuPublishOutletResult.upsert({
        where: {
          publishJobId_outletId: {
            publishJobId,
            outletId: outlet.id,
          },
        },
        create: {
          publishJobId,
          outletId: outlet.id,
          status: MenuPublishOutletStatus.FAILED,
          appliedCount: 0,
          skippedOverrideCount: 0,
          errorMessage,
          attemptedAt,
        },
        update: {
          status: MenuPublishOutletStatus.FAILED,
          appliedCount: 0,
          skippedOverrideCount: 0,
          errorMessage,
          attemptedAt,
        },
      });
    }
  }

  private async recomputeJobSummary(publishJobId: string): Promise<MenuPublishJobResponseDto> {
    const job = await this.prisma.menuPublishJob.findUnique({
      where: { id: publishJobId },
      include: {
        version: { select: { versionNumber: true } },
        outletResults: {
          include: {
            outlet: { select: { name: true } },
          },
          orderBy: [{ outlet: { name: 'asc' } }],
        },
      },
    });
    if (!job) {
      throw new NotFoundException('Menu publish job not found');
    }

    const successCount = job.outletResults.filter(
      (r) => r.status === MenuPublishOutletStatus.SUCCESS,
    ).length;
    const failedCount = job.outletResults.filter(
      (r) => r.status === MenuPublishOutletStatus.FAILED,
    ).length;

    let finalStatus: MenuPublishStatus = MenuPublishStatus.COMPLETED;
    if (failedCount > 0 && successCount > 0) {
      finalStatus = MenuPublishStatus.PARTIAL_FAILURE;
    } else if (failedCount > 0 && successCount === 0) {
      finalStatus = MenuPublishStatus.FAILED;
    }

    const updated = await this.prisma.menuPublishJob.update({
      where: { id: publishJobId },
      data: {
        successCount,
        failedCount,
        status: finalStatus,
      },
    });

    return {
      id: updated.id,
      businessId: updated.businessId,
      versionId: updated.versionId,
      versionNumber: job.version.versionNumber,
      mergePolicy: updated.mergePolicy,
      status: updated.status,
      totalOutlets: updated.totalOutlets,
      successCount: updated.successCount,
      failedCount: updated.failedCount,
      outletResults: job.outletResults.map((r) => ({
        outletId: r.outletId,
        outletName: r.outlet.name,
        status: r.status,
        appliedCount: r.appliedCount,
        skippedOverrideCount: r.skippedOverrideCount,
        errorMessage: r.errorMessage,
        attemptedAt: r.attemptedAt,
      })),
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }
}
