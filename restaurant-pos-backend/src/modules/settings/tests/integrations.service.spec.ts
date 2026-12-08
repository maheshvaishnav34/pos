import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  ConnectorStatus,
  ConnectorType,
  UserStatus,
  WebhookDirection,
  WebhookLogStatus,
} from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { IntegrationsService } from '../integrations/integrations.service.js';
import { WebhookLogService } from '../integrations/webhook-log.service.js';
import {
  decryptConnectorConfig,
  encryptConnectorConfig,
  isEncryptedConfigEnvelope,
} from '../utils/config-encryption.util.js';

const actor: AuthenticatedUser = {
  id: 'actor-1',
  name: 'Admin',
  email: 'admin@test.com',
  username: 'admin',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 20,
  businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
  roles: [],
  permissions: ['integrations.view', 'integrations.manage'],
};

describe('IntegrationsService, ConfigEncryption & WebhookLogService', () => {
  let service: IntegrationsService;
  let webhookLogService: WebhookLogService;
  let prisma: {
    business: { findUnique: ReturnType<typeof vi.fn> };
    integrationConnector: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
    webhookLog: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      business: { findUnique: vi.fn() },
      integrationConnector: {
        create: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
        findMany: vi.fn(),
      },
      webhookLog: {
        create: vi.fn(),
        findMany: vi.fn(),
        count: vi.fn(),
        deleteMany: vi.fn(),
      },
    };

    const tenantAuth = {
      assertCanAccessBusiness: vi.fn(),
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    } as unknown as TenantAuthorizationService;

    webhookLogService = new WebhookLogService(prisma as unknown as PrismaService, tenantAuth);
    service = new IntegrationsService(
      prisma as unknown as PrismaService,
      tenantAuth,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
      webhookLogService,
    );
  });

  it('encrypts connector config at rest using AES-256-GCM and masks secrets in views', async () => {
    const rawConfig = { apiKey: 'rzp_live_secret_9876', webhookSecret: 'whsec_123456' };
    const encrypted = encryptConnectorConfig(rawConfig, 'test-secret-key-at-least-32-chars');
    expect(isEncryptedConfigEnvelope(encrypted)).toBe(true);
    expect(encrypted.ciphertext).not.toContain('rzp_live_secret_9876');
    expect(decryptConnectorConfig(encrypted, 'test-secret-key-at-least-32-chars')).toEqual(
      rawConfig,
    );

    const now = new Date('2026-11-30T00:00:00.000Z');
    prisma.business.findUnique.mockResolvedValue({ id: 'biz-1' });
    prisma.integrationConnector.create.mockResolvedValue({
      id: 'conn-1',
      businessId: 'biz-1',
      outletId: null,
      connectorType: ConnectorType.PAYMENT_GATEWAY,
      platform: 'RAZORPAY',
      status: ConnectorStatus.ACTIVE,
      config: encryptConnectorConfig(rawConfig),
      lastHealthCheckAt: null,
      lastHealthStatus: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

    const created = await service.createConnector(
      'biz-1',
      {
        connectorType: ConnectorType.PAYMENT_GATEWAY,
        platform: 'razorpay',
        config: rawConfig,
      },
      actor,
      {},
    );

    expect(created.platform).toBe('RAZORPAY');
    expect(created.hasConfig).toBe(true);
    expect(created.maskedConfig.apiKey).toBe('****9876');
    expect(JSON.stringify(created)).not.toContain('rzp_live_secret_9876');
  });

  it('validates webhook secret on inbound webhook and appends WebhookLog', async () => {
    const now = new Date('2026-11-30T00:00:00.000Z');
    const encrypted = encryptConnectorConfig({ webhookSecret: 'top-secret' });

    prisma.integrationConnector.findUnique.mockResolvedValue({
      id: 'conn-1',
      businessId: 'biz-1',
      outletId: null,
      connectorType: ConnectorType.AGGREGATOR,
      platform: 'SWIGGY',
      status: ConnectorStatus.INACTIVE,
      config: encrypted,
      lastHealthCheckAt: null,
      lastHealthStatus: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.handleInboundWebhook(
        'conn-1',
        { eventType: 'order.created', payload: {} },
        'top-secret',
      ),
    ).rejects.toThrow(ConflictException);

    prisma.integrationConnector.findUnique.mockResolvedValue({
      id: 'conn-1',
      businessId: 'biz-1',
      outletId: null,
      connectorType: ConnectorType.AGGREGATOR,
      platform: 'SWIGGY',
      status: ConnectorStatus.ACTIVE,
      config: encrypted,
      lastHealthCheckAt: null,
      lastHealthStatus: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });
    prisma.webhookLog.create.mockResolvedValue({
      id: 'log-1',
      connectorId: 'conn-1',
      direction: WebhookDirection.INBOUND,
      eventType: 'order.created',
      payload: { orderId: 'SWG-1' },
      status: WebhookLogStatus.PROCESSED,
      retryCount: 0,
      processedAt: now,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.handleInboundWebhook('conn-1', { eventType: 'order.created', payload: {} }, 'wrong'),
    ).rejects.toThrow(UnauthorizedException);

    const accepted = await service.handleInboundWebhook(
      'conn-1',
      { eventType: 'order.created', payload: { orderId: 'SWG-1' } },
      'top-secret',
    );
    expect(accepted.received).toBe(true);
    expect(accepted.status).toBe(WebhookLogStatus.PROCESSED);

    prisma.webhookLog.deleteMany.mockResolvedValue({ count: 5 });
    const purged = await webhookLogService.purgeExpiredLogs(90, now);
    expect(purged).toBe(5);
  });
});
