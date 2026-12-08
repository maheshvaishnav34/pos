import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../database/prisma.service.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type {
  CreateSupplierDto,
  ListSuppliersQueryDto,
  UpdateSupplierDto,
} from '../dto/supplier.dto.js';

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async create(businessId: string, dto: CreateSupplierDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.supplier.findFirst({
      where: { businessId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Supplier code '${dto.code}' already exists in this business`);
    }

    return this.prisma.supplier.create({
      data: {
        businessId,
        name: dto.name,
        code: dto.code,
        contactName: dto.contactName ?? null,
        email: dto.email ?? null,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
        gstin: dto.gstin ?? null,
        paymentTerms: dto.paymentTerms ?? null,
      },
    });
  }

  async findAll(businessId: string, query: ListSuppliersQueryDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.SupplierWhereInput = { businessId };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { code: { contains: query.search, mode: 'insensitive' } },
      ];
    }
    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    const [items, total] = await Promise.all([
      this.prisma.supplier.findMany({
        where,
        orderBy: { name: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.supplier.count({ where }),
    ]);

    return { items, total, page, limit };
  }

  async findOne(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    return this.getOrThrow(businessId, id);
  }

  async update(businessId: string, id: string, dto: UpdateSupplierDto, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    await this.getOrThrow(businessId, id);

    return this.prisma.supplier.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.contactName !== undefined && { contactName: dto.contactName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.gstin !== undefined && { gstin: dto.gstin }),
        ...(dto.paymentTerms !== undefined && { paymentTerms: dto.paymentTerms }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async remove(businessId: string, id: string, actor: AuthenticatedUser) {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);
    const supplier = await this.getOrThrow(businessId, id);

    return this.prisma.supplier.update({
      where: { id: supplier.id },
      data: { isActive: false },
    });
  }

  private async getOrThrow(businessId: string, id: string) {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id, businessId },
    });
    if (!supplier) {
      throw new NotFoundException(`Supplier ${id} not found`);
    }
    return supplier;
  }
}
