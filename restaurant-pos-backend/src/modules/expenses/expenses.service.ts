import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../database/prisma.service.js';
import { ExpenseStatus, Prisma } from '../../generated/prisma/client.js';
import { AuditService } from '../audit/audit.service.js';
import { TenantAuthorizationService } from '../authorization/tenant-authorization.service.js';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
  ) {}

  async listCategories(businessId: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.expenseCategory.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(
    businessId: string,
    dto: { name: string; code: string },
    actor: AuthenticatedUser,
  ) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.prisma.expenseCategory.create({
      data: {
        businessId,
        name: dto.name.trim(),
        code: dto.code.trim().toUpperCase(),
      },
    });
  }

  async listExpenses(
    outletId: string,
    query: { status?: ExpenseStatus; from?: string; to?: string; page?: number; limit?: number },
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const page = Number(query.page) || 1;
    const limit = Math.min(100, Number(query.limit) || 20);
    const skip = (page - 1) * limit;

    const where: Prisma.ExpenseWhereInput = {
      outletId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            incurredAt: {
              ...(query.from ? { gte: new Date(query.from) } : {}),
              ...(query.to ? { lte: new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, name: true } },
          approvedBy: { select: { id: true, name: true } },
        },
        orderBy: { incurredAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.expense.count({ where }),
    ]);

    return {
      items,
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async createExpense(
    outletId: string,
    dto: {
      categoryId: string;
      amount: string;
      paymentMethod?: string;
      vendorName?: string;
      invoiceRef?: string;
      notes?: string;
      incurredAt?: string;
    },
    actor: AuthenticatedUser,
  ) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const outlet = await this.prisma.outlet.findUnique({ where: { id: outletId } });
    if (!outlet) throw new NotFoundException('Outlet not found');

    return this.prisma.expense.create({
      data: {
        businessId: outlet.businessId,
        outletId,
        categoryId: dto.categoryId,
        amount: new Prisma.Decimal(dto.amount),
        paymentMethod: dto.paymentMethod ?? 'CASH',
        vendorName: dto.vendorName?.trim() || null,
        invoiceRef: dto.invoiceRef?.trim() || null,
        notes: dto.notes?.trim() || null,
        incurredAt: dto.incurredAt ? new Date(dto.incurredAt) : new Date(),
        createdById: actor.id,
      },
      include: { category: true },
    });
  }

  async decideExpense(id: string, status: ExpenseStatus, actor: AuthenticatedUser) {
    const exp = await this.prisma.expense.findUnique({ where: { id } });
    if (!exp) throw new NotFoundException('Expense not found');
    await this.tenantAuth.assertCanAccessOutlet(actor, exp.outletId);

    const updated = await this.prisma.expense.update({
      where: { id },
      data: {
        status,
        approvedById: actor.id,
        approvedAt: new Date(),
      },
      include: { category: true },
    });

    await this.auditService.log({
      businessId: exp.businessId,
      outletId: exp.outletId,
      actorUserId: actor.id,
      action: `expenses.${status.toLowerCase()}`,
      targetType: 'Expense',
      targetId: exp.id,
      status: 'SUCCESS',
    });

    return updated;
  }
}
