import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PurchaseOrderStatus } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type {
  CancelPurchaseOrderDto,
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQueryDto,
  UpdatePurchaseOrderDto,
} from '../dto/purchase-order.dto.js';

@Injectable()
export class PurchaseOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async create(outletId: string, dto: CreatePurchaseOrderDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const outlet = await this.prisma.outlet.findUnique({
      where: { id: outletId },
      select: { id: true, businessId: true },
    });
    if (!outlet) {
      throw new NotFoundException(`Outlet ${outletId} not found`);
    }

    const supplier = await this.prisma.supplier.findFirst({
      where: { id: dto.supplierId, businessId: outlet.businessId, isActive: true },
      select: { id: true },
    });
    if (!supplier) {
      throw new NotFoundException(`Supplier ${dto.supplierId} not found in business`);
    }

    let totalAmount = new Prisma.Decimal('0');
    const itemsData = dto.items.map((item) => {
      const orderedQty = new Prisma.Decimal(item.orderedQty);
      const unitCost = new Prisma.Decimal(item.unitCost);
      const totalCost = orderedQty.mul(unitCost);
      totalAmount = totalAmount.add(totalCost);
      return {
        ingredientId: item.ingredientId,
        orderedQty,
        unit: item.unit,
        unitCost,
        totalCost,
      };
    });

    const count = await this.prisma.purchaseOrder.count({ where: { outletId } });
    const poNumber = `PO-${String(count + 1).padStart(5, '0')}`;

    return this.prisma.purchaseOrder.create({
      data: {
        outletId,
        businessId: outlet.businessId,
        supplierId: dto.supplierId,
        poNumber,
        status: PurchaseOrderStatus.DRAFT,
        expectedDate: dto.expectedDate ? new Date(dto.expectedDate) : null,
        notes: dto.notes ?? null,
        totalAmount,
        createdById: actor.id,
        items: {
          create: itemsData,
        },
      },
      include: {
        supplier: { select: { id: true, name: true, code: true } },
        items: { include: { ingredient: { select: { id: true, name: true, code: true } } } },
      },
    });
  }

  async findAll(outletId: string, query: ListPurchaseOrdersQueryDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.PurchaseOrderWhereInput = { outletId };
    if (query.status) {
      where.status = query.status as PurchaseOrderStatus;
    }

    const [items, total] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where,
        include: {
          supplier: { select: { id: true, name: true, code: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.purchaseOrder.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(outletId: string, id: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const po = await this.prisma.purchaseOrder.findFirst({
      where: { id, outletId },
      include: {
        supplier: true,
        items: {
          include: { ingredient: { select: { id: true, name: true, code: true, unit: true } } },
        },
        goodsReceipts: true,
      },
    });
    if (!po) {
      throw new NotFoundException(`PurchaseOrder ${id} not found`);
    }
    return po;
  }

  async update(
    outletId: string,
    id: string,
    dto: UpdatePurchaseOrderDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const po = await this.getPoOrThrow(id, outletId);
    if (po.status !== PurchaseOrderStatus.DRAFT) {
      throw new ConflictException(
        `Only DRAFT purchase orders can be updated (current: ${po.status})`,
      );
    }

    return this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        ...(dto.expectedDate !== undefined && { expectedDate: new Date(dto.expectedDate) }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
      },
      include: {
        supplier: { select: { id: true, name: true, code: true } },
        items: true,
      },
    });
  }

  async submit(id: string, actor: AuthenticatedUser) {
    const po = await this.getPoOrThrow(id);
    await this.tenantAuth.assertCanAccessOutlet(actor, po.outletId);

    if (po.status !== PurchaseOrderStatus.DRAFT) {
      throw new ConflictException(
        `Only DRAFT purchase orders can be submitted (current: ${po.status})`,
      );
    }

    return this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PurchaseOrderStatus.SUBMITTED },
      include: { items: true },
    });
  }

  async approve(id: string, actor: AuthenticatedUser) {
    const po = await this.getPoOrThrow(id);
    await this.tenantAuth.assertCanAccessOutlet(actor, po.outletId);

    if (po.status !== PurchaseOrderStatus.SUBMITTED) {
      throw new ConflictException(
        `Only SUBMITTED purchase orders can be approved (current: ${po.status})`,
      );
    }

    return this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: PurchaseOrderStatus.APPROVED,
        approvedById: actor.id,
        approvedAt: new Date(),
      },
      include: { items: true },
    });
  }

  async cancel(id: string, dto: CancelPurchaseOrderDto, actor: AuthenticatedUser) {
    const po = await this.getPoOrThrow(id);
    await this.tenantAuth.assertCanAccessOutlet(actor, po.outletId);

    if (po.status === PurchaseOrderStatus.RECEIVED || po.status === PurchaseOrderStatus.CANCELLED) {
      throw new ConflictException(`Cannot cancel purchase order in status ${po.status}`);
    }

    return this.prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: PurchaseOrderStatus.CANCELLED,
        cancelReason: dto.cancelReason,
      },
    });
  }

  private async getPoOrThrow(id: string, outletId?: string) {
    const where: Prisma.PurchaseOrderWhereInput = outletId ? { id, outletId } : { id };
    const po = await this.prisma.purchaseOrder.findFirst({ where });
    if (!po) {
      throw new NotFoundException(`PurchaseOrder ${id} not found`);
    }
    return po;
  }
}
