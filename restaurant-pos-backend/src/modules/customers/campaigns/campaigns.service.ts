import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async listTags(businessId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.customerTag.findMany({
      where: { businessId },
      include: { _count: { select: { assignments: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async createTag(
    businessId: string,
    dto: { name: string; color?: string; discountPercent?: string; description?: string },
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.customerTag.create({
      data: {
        businessId,
        name: dto.name.trim(),
        color: dto.color ?? '#e11d48',
        discountPercent: new Prisma.Decimal(dto.discountPercent ?? '0'),
        description: dto.description ?? null,
      },
    });
  }

  async deleteTag(businessId: string, tagId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const tag = await this.prisma.customerTag.findFirst({ where: { id: tagId, businessId } });
    if (!tag) throw new NotFoundException('Customer tag not found');
    await this.prisma.customerTag.delete({ where: { id: tagId } });
    return { deleted: true };
  }

  async assignTag(customerId: string, tagId: string, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    this.tenantAuth.assertCanAccessBusiness(actor, customer.businessId);

    return this.prisma.customerTagAssignment.upsert({
      where: { customerId_tagId: { customerId, tagId } },
      create: { customerId, tagId },
      update: {},
      include: { tag: true },
    });
  }

  async removeTag(customerId: string, tagId: string, actor: AuthenticatedUser) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new NotFoundException('Customer not found');
    this.tenantAuth.assertCanAccessBusiness(actor, customer.businessId);
    await this.prisma.customerTagAssignment.deleteMany({ where: { customerId, tagId } });
    return { removed: true };
  }

  async mergeCustomers(
    businessId: string,
    dto: { primaryCustomerId: string; duplicateCustomerId: string },
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    if (dto.primaryCustomerId === dto.duplicateCustomerId) {
      throw new BadRequestException('Primary and duplicate customer IDs must differ');
    }

    const [primary, duplicate] = await Promise.all([
      this.prisma.customer.findFirst({ where: { id: dto.primaryCustomerId, businessId } }),
      this.prisma.customer.findFirst({ where: { id: dto.duplicateCustomerId, businessId } }),
    ]);
    if (!primary || !duplicate) throw new NotFoundException('Customer record not found');

    const merged = await this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: { customerId: duplicate.id },
        data: { customerId: primary.id },
      });
      await tx.loyaltyTransaction.updateMany({
        where: { customerId: duplicate.id },
        data: { customerId: primary.id },
      });
      await tx.couponUsage.updateMany({
        where: { customerId: duplicate.id },
        data: { customerId: primary.id },
      });
      await tx.customerFeedback.updateMany({
        where: { customerId: duplicate.id },
        data: { customerId: primary.id },
      });

      const dupTags = await tx.customerTagAssignment.findMany({
        where: { customerId: duplicate.id },
      });
      for (const dt of dupTags) {
        await tx.customerTagAssignment.upsert({
          where: { customerId_tagId: { customerId: primary.id, tagId: dt.tagId } },
          create: { customerId: primary.id, tagId: dt.tagId },
          update: {},
        });
      }

      const updatedPrimary = await tx.customer.update({
        where: { id: primary.id },
        data: {
          loyaltyPoints: primary.loyaltyPoints.add(duplicate.loyaltyPoints),
          totalVisits: primary.totalVisits + duplicate.totalVisits,
          totalSpend: primary.totalSpend.add(duplicate.totalSpend),
          email: primary.email ?? duplicate.email,
          dateOfBirth: primary.dateOfBirth ?? duplicate.dateOfBirth,
          anniversary: primary.anniversary ?? duplicate.anniversary,
        },
      });

      await tx.customer.delete({ where: { id: duplicate.id } });
      return updatedPrimary;
    });

    await this.auditService.log({
      businessId,
      actorUserId: actor.id,
      action: 'customers.merged',
      targetType: 'Customer',
      targetId: primary.id,
      status: 'SUCCESS',
      metadata: { mergedDuplicateId: duplicate.id },
    });

    return merged;
  }

  async listCampaigns(businessId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.customerCampaign.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCampaign(
    businessId: string,
    dto: {
      name: string;
      triggerType: string;
      channel?: string;
      targetTagIds?: string[];
      messageTemplate: string;
      couponId?: string;
      scheduledAt?: string;
    },
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.customerCampaign.create({
      data: {
        businessId,
        name: dto.name.trim(),
        triggerType: dto.triggerType,
        channel: dto.channel ?? 'SMS',
        targetTagIds: dto.targetTagIds ?? [],
        messageTemplate: dto.messageTemplate,
        couponId: dto.couponId ?? null,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        status: dto.scheduledAt ? 'SCHEDULED' : 'DRAFT',
        createdById: actor.id,
      },
    });
  }

  async executeCampaign(businessId: string, campaignId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const campaign = await this.prisma.customerCampaign.findFirst({
      where: { id: campaignId, businessId },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');

    const tagIds = Array.isArray(campaign.targetTagIds) ? (campaign.targetTagIds as string[]) : [];
    const recipientCount = await this.prisma.customer.count({
      where: {
        businessId,
        isSuppressed: false,
        status: 'ACTIVE',
        ...(tagIds.length > 0 ? { tagAssignments: { some: { tagId: { in: tagIds } } } } : {}),
      },
    });

    return this.prisma.customerCampaign.update({
      where: { id: campaign.id },
      data: {
        status: 'SENT',
        recipientCount,
        sentCount: recipientCount,
      },
    });
  }
}
