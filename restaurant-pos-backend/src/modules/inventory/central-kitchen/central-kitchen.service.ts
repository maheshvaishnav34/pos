import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  StockMovementType,
  StockRequestStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { StockService } from '../stock/stock.service.js';
import type {
  CreateStockRequestDto,
  ListStockRequestsQueryDto,
  ProcessStockRequestDto,
} from './central-kitchen.dto.js';

@Injectable()
export class CentralKitchenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly stockService: StockService,
    private readonly auditService: AuditService,
  ) {}

  async listStockRequests(
    outletId: string,
    query: ListStockRequestsQueryDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);

    const where: Prisma.StockRequestWhereInput = {
      ...(query.direction === 'INCOMING'
        ? { supplyingOutletId: outletId }
        : query.direction === 'OUTGOING'
          ? { requestingOutletId: outletId }
          : { OR: [{ requestingOutletId: outletId }, { supplyingOutletId: outletId }] }),
      ...(query.status ? { status: query.status } : {}),
    };

    return this.prisma.stockRequest.findMany({
      where,
      include: {
        requestingOutlet: { select: { id: true, name: true, code: true, outletType: true } },
        supplyingOutlet: { select: { id: true, name: true, code: true, outletType: true } },
        items: { include: { ingredient: { select: { id: true, name: true, code: true, unit: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async createStockRequest(
    outletId: string,
    dto: CreateStockRequestDto,
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const [requesting, supplying] = await Promise.all([
      this.prisma.outlet.findUnique({ where: { id: outletId } }),
      this.prisma.outlet.findUnique({ where: { id: dto.supplyingOutletId } }),
    ]);
    if (!requesting || !supplying || requesting.businessId !== supplying.businessId) {
      throw new BadRequestException('Requesting and supplying outlets must belong to the same business');
    }

    const requestNumber = `CKR-${Date.now().toString().slice(-6)}`;
    return this.prisma.stockRequest.create({
      data: {
        businessId: requesting.businessId,
        requestNumber,
        requestingOutletId: outletId,
        supplyingOutletId: dto.supplyingOutletId,
        status: StockRequestStatus.SUBMITTED,
        requestedById: actor.id,
        notes: dto.notes ?? null,
        items: {
          create: dto.items.map((item) => ({
            ingredientId: item.ingredientId,
            requestedQty: new Prisma.Decimal(item.requestedQty),
            unit: item.unit ?? 'KG',
          })),
        },
      },
      include: { items: { include: { ingredient: true } } },
    });
  }

  async approveStockRequest(id: string, dto: ProcessStockRequestDto, actor: AuthenticatedUser) {
    const req = await this.prisma.stockRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, req.supplyingOutletId);

    const qtyMap = new Map((dto.items ?? []).map((i) => [i.itemId, i.quantity]));

    return this.prisma.$transaction(async (tx) => {
      for (const item of req.items) {
        const approved = qtyMap.has(item.id)
          ? new Prisma.Decimal(qtyMap.get(item.id)!)
          : item.requestedQty;
        await tx.stockRequestItem.update({
          where: { id: item.id },
          data: { approvedQty: approved },
        });
      }

      return tx.stockRequest.update({
        where: { id },
        data: { status: StockRequestStatus.APPROVED, approvedById: actor.id },
        include: { items: { include: { ingredient: true } } },
      });
    });
  }

  async dispatchStockRequest(id: string, dto: ProcessStockRequestDto, actor: AuthenticatedUser) {
    const req = await this.prisma.stockRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, req.supplyingOutletId);

    const qtyMap = new Map((dto.items ?? []).map((i) => [i.itemId, i.quantity]));

    const updated = await this.prisma.$transaction(async (tx) => {
      for (const item of req.items) {
        const dispatchQty = qtyMap.has(item.id)
          ? new Prisma.Decimal(qtyMap.get(item.id)!)
          : item.approvedQty.gt(0)
            ? item.approvedQty
            : item.requestedQty;

        if (dispatchQty.lte(0)) continue;

        const bal = await tx.stockBalance.findUnique({
          where: {
            outletId_ingredientId: {
              outletId: req.supplyingOutletId,
              ingredientId: item.ingredientId,
            },
          },
        });
        const unitCost = bal?.avgCost ?? new Prisma.Decimal(0);

        await tx.stockLedger.create({
          data: {
            outletId: req.supplyingOutletId,
            ingredientId: item.ingredientId,
            movementType: StockMovementType.TRANSFER_OUT,
            qty: dispatchQty.neg(),
            unitCost,
            totalCost: dispatchQty.mul(unitCost).neg(),
            referenceType: 'STOCK_REQUEST',
            referenceId: req.id,
            performedById: actor.id,
            notes: `Central Kitchen dispatch ${req.requestNumber}`,
          },
        });

        await this.stockService.upsertBalance(
          tx,
          req.supplyingOutletId,
          item.ingredientId,
          dispatchQty.neg(),
          unitCost,
        );

        await tx.stockRequestItem.update({
          where: { id: item.id },
          data: { dispatchedQty: dispatchQty, unitCost },
        });
      }

      return tx.stockRequest.update({
        where: { id },
        data: { status: StockRequestStatus.DISPATCHED, dispatchedAt: new Date() },
        include: { items: { include: { ingredient: true } } },
      });
    });

    await this.auditService.log({
      businessId: req.businessId,
      outletId: req.supplyingOutletId,
      actorUserId: actor.id,
      action: 'central_kitchen.dispatched',
      targetType: 'StockRequest',
      targetId: req.id,
      status: 'SUCCESS',
    });

    return updated;
  }

  async receiveStockRequest(id: string, dto: ProcessStockRequestDto, actor: AuthenticatedUser) {
    const req = await this.prisma.stockRequest.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!req) throw new NotFoundException('Stock request not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, req.requestingOutletId);

    const inputMap = new Map((dto.items ?? []).map((i) => [i.itemId, i]));

    return this.prisma.$transaction(async (tx) => {
      for (const item of req.items) {
        const input = inputMap.get(item.id);
        const receivedQty = input
          ? new Prisma.Decimal(input.quantity)
          : item.dispatchedQty.gt(0)
            ? item.dispatchedQty
            : item.requestedQty;
        const damagedQty = input?.damagedQty ? new Prisma.Decimal(input.damagedQty) : new Prisma.Decimal(0);

        if (receivedQty.gt(0)) {
          await tx.stockLedger.create({
            data: {
              outletId: req.requestingOutletId,
              ingredientId: item.ingredientId,
              movementType: StockMovementType.TRANSFER_IN,
              qty: receivedQty,
              unitCost: item.unitCost,
              totalCost: receivedQty.mul(item.unitCost),
              referenceType: 'STOCK_REQUEST',
              referenceId: req.id,
              performedById: actor.id,
              notes: `Received from Central Kitchen (${req.requestNumber})`,
            },
          });

          await this.stockService.upsertBalance(
            tx,
            req.requestingOutletId,
            item.ingredientId,
            receivedQty,
            item.unitCost,
          );
        }

        if (damagedQty.gt(0)) {
          await tx.stockLedger.create({
            data: {
              outletId: req.supplyingOutletId,
              ingredientId: item.ingredientId,
              movementType: StockMovementType.WASTAGE,
              qty: damagedQty.neg(),
              unitCost: item.unitCost,
              totalCost: damagedQty.mul(item.unitCost).neg(),
              referenceType: 'DAMAGED_RETURN',
              referenceId: req.id,
              performedById: actor.id,
              notes: input?.returnReason ?? `Damaged stock returned from ${req.requestNumber}`,
            },
          });
        }

        await tx.stockRequestItem.update({
          where: { id: item.id },
          data: {
            receivedQty,
            damagedQty,
            returnReason: input?.returnReason ?? null,
          },
        });
      }

      return tx.stockRequest.update({
        where: { id },
        data: { status: StockRequestStatus.RECEIVED, receivedAt: new Date() },
        include: { items: { include: { ingredient: true } } },
      });
    });
  }
}
