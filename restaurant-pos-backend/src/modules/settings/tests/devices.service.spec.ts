import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { DeviceType, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { DevicesService } from '../devices/devices.service.js';

const actor: AuthenticatedUser = {
  id: 'actor-1',
  name: 'Manager',
  email: 'mgr@test.com',
  username: 'mgr',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 30,
  businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
  roles: [],
  permissions: ['settings.view', 'devices.manage'],
};

describe('DevicesService', () => {
  let service: DevicesService;
  let prisma: {
    outlet: { findUnique: ReturnType<typeof vi.fn> };
    deviceRegistration: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(() => {
    prisma = {
      outlet: { findUnique: vi.fn() },
      deviceRegistration: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn(),
      },
    };

    service = new DevicesService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );
  });

  it('rejects duplicate deviceCode within the same outlet', async () => {
    prisma.outlet.findUnique.mockResolvedValue({ id: 'outlet-1', businessId: 'biz-1' });
    prisma.deviceRegistration.findFirst.mockResolvedValue({ id: 'dev-existing' });

    await expect(
      service.registerDevice(
        'outlet-1',
        {
          deviceType: DeviceType.POS_TERMINAL,
          deviceName: 'Front POS',
          deviceCode: 'pos-01',
        },
        actor,
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('records heartbeat to mark active device online and expires stale heartbeats after 5 minutes', async () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    prisma.deviceRegistration.findUnique.mockResolvedValue({
      id: 'dev-1',
      outletId: 'outlet-1',
      isActive: true,
    });
    prisma.deviceRegistration.update.mockResolvedValue({
      id: 'dev-1',
      outletId: 'outlet-1',
      deviceType: DeviceType.PRINTER,
      deviceName: 'Kitchen KOT Printer',
      deviceCode: 'PRT-KOT-1',
      ipAddress: '192.168.1.90',
      macAddress: null,
      printerType: 'THERMAL',
      printerWidth: 80,
      printerIpPort: '192.168.1.90:9100',
      isOnline: true,
      lastHeartbeatAt: now,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const online = await service.recordHeartbeat('dev-1', actor);
    expect(online.isOnline).toBe(true);

    prisma.deviceRegistration.updateMany.mockResolvedValue({ count: 2 });
    const expiredCount = await service.markStaleDevicesOffline(5, now, 'outlet-1');
    expect(expiredCount).toBe(2);

    const callArg = prisma.deviceRegistration.updateMany.mock.calls[0][0] as {
      where: {
        outletId?: string;
        isOnline: boolean;
        OR: Array<{ lastHeartbeatAt?: { lt: Date } | null }>;
      };
      data: { isOnline: boolean };
    };
    expect(callArg.data.isOnline).toBe(false);
    expect(callArg.where.OR[0]?.lastHeartbeatAt).toEqual({
      lt: new Date('2026-11-30T11:55:00.000Z'),
    });
  });
});
