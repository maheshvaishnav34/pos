import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { PrismaService } from '../../../database/prisma.service.js';
import {
  ConnectorStatus,
  type IntegrationConnector,
  Prisma,
  WebhookDirection,
  WebhookLogStatus,
} from '../../../generated/prisma/client.js';
import { AuditService } from '../../audit/audit.service.js';
import { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { RequestMetadata } from '../../permissions/permissions.service.js';
import type {
  CreateIntegrationConnectorDto,
  InboundWebhookDto,
  UpdateIntegrationConnectorDto,
} from '../dto/integration.dto.js';
import type { IntegrationConnectorView } from '../interfaces/settings.interface.js';
import {
  decryptConnectorConfig,
  encryptConnectorConfig,
  maskConnectorConfig,
} from '../utils/config-encryption.util.js';
import { WebhookLogService } from './webhook-log.service.js';

export function toConnectorView(row: IntegrationConnector): IntegrationConnectorView {
  let maskedConfig: Record<string, unknown>;
  let hasConfig: boolean;
  try {
    const decrypted = decryptConnectorConfig(row.config);
    hasConfig = Object.keys(decrypted).length > 0;
    maskedConfig = maskConnectorConfig(decrypted);
  } catch {
    hasConfig = true;
    maskedConfig = {};
  }

  return {
    id: row.id,
    businessId: row.businessId,
    outletId: row.outletId,
    connectorType: row.connectorType,
    platform: row.platform,
    status: row.status,
    hasConfig,
    maskedConfig,
    lastHealthCheckAt: row.lastHealthCheckAt,
    lastHealthStatus: row.lastHealthStatus,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class IntegrationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly auditService: AuditService,
    private readonly webhookLogService: WebhookLogService,
  ) {}

  async listConnectors(
    businessId: string,
    actor: AuthenticatedUser,
  ): Promise<IntegrationConnectorView[]> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    const rows = await this.prisma.integrationConnector.findMany({
      where: { businessId },
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(toConnectorView);
  }

  async createConnector(
    businessId: string,
    dto: CreateIntegrationConnectorDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<IntegrationConnectorView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true },
    });
    if (!business) {
      throw new NotFoundException(`Business ${businessId} not found`);
    }

    if (dto.outletId) {
      await this.tenantAuth.assertCanAccessOutlet(actor, dto.outletId);
      const outlet = await this.prisma.outlet.findFirst({
        where: { id: dto.outletId, businessId },
        select: { id: true },
      });
      if (!outlet) {
        throw new BadRequestException(
          `Outlet ${dto.outletId} does not belong to business ${businessId}`,
        );
      }
    }

    const encryptedConfig = encryptConnectorConfig(dto.config);

    const created = await this.prisma.integrationConnector.create({
      data: {
        businessId,
        outletId: dto.outletId ?? null,
        connectorType: dto.connectorType,
        platform: dto.platform.trim().toUpperCase(),
        status: dto.status ?? ConnectorStatus.ACTIVE,
        config: encryptedConfig as unknown as Prisma.InputJsonValue,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: created.outletId,
      action: 'settings.integration.created',
      targetType: 'INTEGRATION_CONNECTOR',
      targetId: created.id,
      status: 'SUCCESS',
      metadata: { connectorType: created.connectorType, platform: created.platform },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toConnectorView(created);
  }

  async updateConnector(
    businessId: string,
    id: string,
    dto: UpdateIntegrationConnectorDto,
    actor: AuthenticatedUser,
    meta: RequestMetadata,
  ): Promise<IntegrationConnectorView> {
    this.tenantAuth.assertCanAccessBusiness(actor, businessId);

    const existing = await this.prisma.integrationConnector.findFirst({
      where: { id, businessId },
    });
    if (!existing) {
      throw new NotFoundException(`IntegrationConnector ${id} not found in business`);
    }

    if (dto.outletId) {
      await this.tenantAuth.assertCanAccessOutlet(actor, dto.outletId);
      const outlet = await this.prisma.outlet.findFirst({
        where: { id: dto.outletId, businessId },
        select: { id: true },
      });
      if (!outlet) {
        throw new BadRequestException(
          `Outlet ${dto.outletId} does not belong to business ${businessId}`,
        );
      }
    }

    const encryptedConfig = dto.config
      ? (encryptConnectorConfig(dto.config) as unknown as Prisma.InputJsonValue)
      : undefined;

    const updated = await this.prisma.integrationConnector.update({
      where: { id },
      data: {
        ...(dto.outletId !== undefined && { outletId: dto.outletId }),
        ...(dto.connectorType !== undefined && { connectorType: dto.connectorType }),
        ...(dto.platform !== undefined && { platform: dto.platform.trim().toUpperCase() }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(encryptedConfig !== undefined && { config: encryptedConfig }),
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      businessId,
      outletId: updated.outletId,
      action: 'settings.integration.updated',
      targetType: 'INTEGRATION_CONNECTOR',
      targetId: id,
      status: 'SUCCESS',
      metadata: { platform: updated.platform, status: updated.status },
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      requestId: meta.requestId ?? null,
    });

    return toConnectorView(updated);
  }

  async testHealth(id: string, actor: AuthenticatedUser): Promise<IntegrationConnectorView> {
    const connector = await this.prisma.integrationConnector.findUnique({
      where: { id },
    });
    if (!connector) {
      throw new NotFoundException(`IntegrationConnector ${id} not found`);
    }

    this.tenantAuth.assertCanAccessBusiness(actor, connector.businessId);

    const now = new Date();
    let isHealthy = connector.status === ConnectorStatus.ACTIVE;
    let errorMessage: string | null = null;
    try {
      const decrypted = decryptConnectorConfig(connector.config);
      if (Object.keys(decrypted).length === 0) {
        isHealthy = false;
        errorMessage = 'Connector configuration is empty';
      }
    } catch {
      isHealthy = false;
      errorMessage = 'Failed to decrypt connector configuration';
    }

    const updated = await this.prisma.integrationConnector.update({
      where: { id },
      data: {
        lastHealthCheckAt: now,
        lastHealthStatus: isHealthy ? 'HEALTHY' : 'DEGRADED',
        errorMessage,
      },
    });

    await this.webhookLogService.appendLog({
      connectorId: id,
      direction: WebhookDirection.OUTBOUND,
      eventType: 'connector.health_check',
      payload: {
        platform: updated.platform,
        healthStatus: updated.lastHealthStatus,
      },
      status: isHealthy ? WebhookLogStatus.PROCESSED : WebhookLogStatus.FAILED,
      processedAt: now,
      errorMessage,
    });

    return toConnectorView(updated);
  }

  async handleInboundWebhook(id: string, dto: InboundWebhookDto, webhookSecretHeader?: string) {
    const connector = await this.prisma.integrationConnector.findUnique({
      where: { id },
    });
    if (!connector) {
      throw new NotFoundException(`IntegrationConnector ${id} not found`);
    }

    if (connector.status !== ConnectorStatus.ACTIVE) {
      throw new ConflictException(`IntegrationConnector ${id} is not ACTIVE`);
    }

    const decrypted = decryptConnectorConfig(connector.config);
    const configuredSecret = decrypted.webhookSecret;
    if (typeof configuredSecret === 'string' && configuredSecret.length > 0) {
      if (webhookSecretHeader !== configuredSecret) {
        await this.webhookLogService.appendLog({
          connectorId: id,
          direction: WebhookDirection.INBOUND,
          eventType: dto.eventType,
          payload: dto.payload,
          status: WebhookLogStatus.FAILED,
          errorMessage: 'Invalid webhook secret signature',
        });
        throw new UnauthorizedException('Invalid webhook signature');
      }
    }

    const now = new Date();
    const log = await this.webhookLogService.appendLog({
      connectorId: id,
      direction: WebhookDirection.INBOUND,
      eventType: dto.eventType,
      payload: dto.payload,
      status: WebhookLogStatus.PROCESSED,
      processedAt: now,
    });

    return {
      received: true,
      connectorId: id,
      platform: connector.platform,
      logId: log.id,
      status: log.status,
      processedAt: log.processedAt,
    };
  }
}
