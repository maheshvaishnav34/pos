import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  Prisma,
  WebhookDirection,
  type WebhookLog,
  WebhookLogStatus,
} from '../../../generated/prisma/client.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { ListWebhookLogsQueryDto } from '../dto/integration.dto.js';
import type { WebhookLogView } from '../interfaces/settings.interface.js';

export const DEFAULT_WEBHOOK_RETENTION_DAYS = 90;

function toWebhookLogView(row: WebhookLog): WebhookLogView {
  return {
    id: row.id,
    connectorId: row.connectorId,
    direction: row.direction,
    eventType: row.eventType,
    payload: row.payload,
    status: row.status,
    retryCount: row.retryCount,
    processedAt: row.processedAt,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class WebhookLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
  ) {}

  async appendLog(input: {
    connectorId: string;
    direction: WebhookDirection;
    eventType: string;
    payload: Record<string, unknown>;
    status: WebhookLogStatus;
    processedAt?: Date | null;
    errorMessage?: string | null;
  }): Promise<WebhookLogView> {
    const created = await this.prisma.webhookLog.create({
      data: {
        connectorId: input.connectorId,
        direction: input.direction,
        eventType: input.eventType,
        payload: input.payload as Prisma.InputJsonValue,
        status: input.status,
        retryCount: 0,
        processedAt: input.processedAt ?? null,
        errorMessage: input.errorMessage ?? null,
      },
    });

    return toWebhookLogView(created);
  }

  async listLogsForConnector(
    connectorId: string,
    query: ListWebhookLogsQueryDto,
    actor: AuthenticatedUser,
  ) {
    const connector = await this.prisma.integrationConnector.findUnique({
      where: { id: connectorId },
      select: { id: true, businessId: true, outletId: true },
    });
    if (!connector) {
      throw new NotFoundException(`IntegrationConnector ${connectorId} not found`);
    }

    this.tenantAuth.assertCanAccessBusiness(actor, connector.businessId);
    if (connector.outletId) {
      await this.tenantAuth.assertCanAccessOutlet(actor, connector.outletId);
    }

    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const where: Prisma.WebhookLogWhereInput = {
      connectorId,
      ...(query.status !== undefined && { status: query.status }),
      ...(query.direction !== undefined && { direction: query.direction }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.webhookLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.webhookLog.count({ where }),
    ]);

    return {
      items: rows.map(toWebhookLogView),
      total,
      page,
      limit,
    };
  }

  async purgeExpiredLogs(
    retentionDays = DEFAULT_WEBHOOK_RETENTION_DAYS,
    now = new Date(),
  ): Promise<number> {
    const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
    const result = await this.prisma.webhookLog.deleteMany({
      where: {
        createdAt: { lt: cutoff },
      },
    });
    return result.count;
  }
}
