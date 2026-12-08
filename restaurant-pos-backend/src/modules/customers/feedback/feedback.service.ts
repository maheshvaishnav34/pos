import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { FeedbackStatus, type Prisma } from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateFeedbackDto,
  ListFeedbackQueryDto,
  RespondFeedbackDto,
  UpdateFeedbackDto,
} from '../dto/feedback.dto.js';

@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    outletId: string,
    dto: CreateFeedbackDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, businessId: outlet.businessId },
        select: { id: true },
      });
      if (!customer) {
        throw new NotFoundException(`Customer ${dto.customerId} not found in business`);
      }
    }

    if (dto.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: dto.orderId, outletId },
        select: { id: true },
      });
      if (!order) {
        throw new BadRequestException(`Order ${dto.orderId} does not belong to this outlet`);
      }
    }

    const created = await this.prisma.customerFeedback.create({
      data: {
        businessId: outlet.businessId,
        outletId,
        customerId: dto.customerId ?? null,
        orderId: dto.orderId ?? null,
        rating: dto.rating,
        comment: dto.comment ?? null,
        status: FeedbackStatus.OPEN,
        source: dto.source ?? 'MANUAL',
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: outlet.businessId,
      outletId,
      action: 'feedback.created',
      targetType: 'CUSTOMER_FEEDBACK',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { rating: created.rating, source: created.source },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return created;
  }

  async findAll(outletId: string, query: ListFeedbackQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.CustomerFeedbackWhereInput = { outletId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.rating) {
      where.rating = query.rating;
    }

    const [items, total] = await Promise.all([
      this.prisma.customerFeedback.findMany({
        where,
        include: {
          customer: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.customerFeedback.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async update(outletId: string, id: string, dto: UpdateFeedbackDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const existing = await this.prisma.customerFeedback.findFirst({
      where: { id, outletId },
    });
    if (!existing) {
      throw new NotFoundException(`Feedback ${id} not found in outlet`);
    }

    return this.prisma.customerFeedback.update({
      where: { id },
      data: {
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.comment !== undefined && { comment: dto.comment }),
        ...(dto.status === FeedbackStatus.RESOLVED || dto.status === FeedbackStatus.CLOSED
          ? { resolvedAt: new Date(), respondedById: actor.id }
          : {}),
      },
    });
  }

  async respond(
    id: string,
    dto: RespondFeedbackDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ) {
    const existing = await this.prisma.customerFeedback.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Feedback ${id} not found`);
    }

    await this.tenantAuth.assertCanAccessOutlet(actor, existing.outletId);

    if (existing.status === FeedbackStatus.CLOSED) {
      throw new ConflictException('Closed feedback tickets cannot be modified');
    }

    const nextStatus = dto.status ?? FeedbackStatus.RESOLVED;
    const isResolved =
      nextStatus === FeedbackStatus.RESOLVED || nextStatus === FeedbackStatus.CLOSED;

    const updated = await this.prisma.customerFeedback.update({
      where: { id },
      data: {
        status: nextStatus,
        respondedById: actor.id,
        responseNotes: dto.responseNotes,
        resolvedAt: isResolved ? new Date() : existing.resolvedAt,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId: existing.businessId,
      outletId: existing.outletId,
      action: 'feedback.responded',
      targetType: 'CUSTOMER_FEEDBACK',
      targetId: id,
      status: 'SUCCESS',
      metadata: { status: nextStatus },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return updated;
  }
}
