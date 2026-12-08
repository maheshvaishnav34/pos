import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  ReportExportFormat,
  ReportExportStatus,
} from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestReportExportDto } from '../dto/report-export.dto.js';
import { InventoryReportService } from '../inventory/inventory-report.service.js';
import { PaymentReportService } from '../payments/payment-report.service.js';
import { SalesReportService } from '../sales/sales-report.service.js';

function convertObjectToCsv(data: Record<string, unknown>): string {
  const keys = Object.keys(data);
  const header = keys.join(',');
  const row = keys
    .map((k) => {
      const val = data[k];
      const str =
        val === null || val === undefined
          ? ''
          : typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean'
            ? String(val)
            : JSON.stringify(val);
      return `"${str.replace(/"/g, '""')}"`;
    })
    .join(',');
  return `${header}\n${row}\n`;
}

@Injectable()
export class ReportExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly salesReport: SalesReportService,
    private readonly paymentReport: PaymentReportService,
    private readonly inventoryReport: InventoryReportService,
  ) {}

  async requestExport(outletId: string, dto: RequestReportExportDto, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    const format = dto.format ?? ReportExportFormat.CSV;

    const job = await this.prisma.reportExport.create({
      data: {
        outletId,
        reportType: dto.reportType.toUpperCase(),
        format,
        parameters: dto.parameters as Prisma.InputJsonValue,
        status: ReportExportStatus.PENDING,
        requestedById: actor.id,
      },
    });

    // Execute export asynchronously
    setImmediate(() => {
      void this.processExportJob(job.id, outletId, job.reportType, format, dto.parameters, actor);
    });

    return job;
  }

  async processExportJob(
    exportId: string,
    outletId: string,
    reportType: string,
    format: ReportExportFormat,
    parameters: Record<string, unknown>,
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      const from =
        typeof parameters.from === 'string'
          ? parameters.from
          : new Date().toISOString().slice(0, 10);
      const to = typeof parameters.to === 'string' ? parameters.to : from;

      let payload: Record<string, unknown>;
      switch (reportType) {
        case 'SALES_SUMMARY':
          payload = await this.salesReport.getSummary(outletId, from, to, actor);
          break;
        case 'PAYMENTS_SUMMARY':
          payload = await this.paymentReport.getSummary(outletId, from, to, actor);
          break;
        case 'INVENTORY_STATUS':
          payload = await this.inventoryReport.getStockStatus(outletId, actor);
          break;
        default:
          throw new BadRequestException(`Unsupported reportType: ${reportType}`);
      }

      const content =
        format === ReportExportFormat.JSON
          ? JSON.stringify(payload, null, 2)
          : convertObjectToCsv(payload);

      await this.prisma.reportExport.update({
        where: { id: exportId },
        data: {
          status: ReportExportStatus.COMPLETED,
          fileUrl: `/api/v1/reports/exports/${exportId}`,
          content,
          generatedAt: new Date(),
        },
      });
    } catch (err) {
      await this.prisma.reportExport.update({
        where: { id: exportId },
        data: {
          status: ReportExportStatus.FAILED,
          errorMessage: err instanceof Error ? err.message : String(err),
        },
      });
    }
  }

  async listExports(outletId: string, actor: AuthenticatedUser) {
    await this.tenantAuth.assertCanAccessOutlet(actor, outletId);
    return this.prisma.reportExport.findMany({
      where: { outletId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async getExport(id: string, actor: AuthenticatedUser) {
    const job = await this.prisma.reportExport.findUnique({ where: { id } });
    if (!job) {
      throw new NotFoundException(`ReportExport ${id} not found`);
    }
    await this.tenantAuth.assertCanAccessOutlet(actor, job.outletId);
    return job;
  }
}
