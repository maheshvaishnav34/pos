import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import { NotificationChannel, UserStatus } from '../../../generated/prisma/client.js';
import type { AuditService } from '../../audit/audit.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import { NotificationDispatchService } from '../notification-dispatch.service.js';
import { NotificationsService } from '../notifications.service.js';

const actor: AuthenticatedUser = {
  id: 'user-1',
  name: 'Outlet Manager',
  email: 'mgr@test.com',
  username: 'mgr',
  phone: null,
  status: UserStatus.ACTIVE,
  isSuperAdmin: false,
  highestHierarchyLevel: 30,
  businesses: [{ businessId: 'biz-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'outlet-1', businessId: 'biz-1', isActive: true }],
  roles: [],
  permissions: ['notifications.view', 'notifications.manage'],
};

describe('NotificationsService & NotificationDispatchService', () => {
  let notificationsService: NotificationsService;
  let dispatchService: NotificationDispatchService;
  let prisma: {
    notification: {
      create: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
    outlet: { findUnique: ReturnType<typeof vi.fn> };
    userOutletAccess: { findMany: ReturnType<typeof vi.fn> };
    businessUser: { findMany: ReturnType<typeof vi.fn> };
  };
  let eventEmitter: { emit: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    prisma = {
      notification: {
        create: vi.fn(),
        findMany: vi.fn(),
        findFirst: vi.fn(),
        count: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        delete: vi.fn(),
      },
      outlet: { findUnique: vi.fn() },
      userOutletAccess: { findMany: vi.fn() },
      businessUser: { findMany: vi.fn() },
    };
    eventEmitter = { emit: vi.fn() };

    notificationsService = new NotificationsService(prisma as unknown as PrismaService);
    dispatchService = new NotificationDispatchService(
      prisma as unknown as PrismaService,
      {
        assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
      } as unknown as TenantAuthorizationService,
      { log: vi.fn().mockResolvedValue(undefined) } as unknown as AuditService,
      eventEmitter as unknown as EventEmitter2,
    );
  });

  it('persists notification and emits notification.created for WebSocket user room delivery', async () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    prisma.notification.create.mockResolvedValue({
      id: 'notif-1',
      userId: 'user-1',
      businessId: 'biz-1',
      outletId: 'outlet-1',
      type: 'LOW_STOCK',
      title: 'Low Stock Alert',
      body: 'Paneer below reorder level',
      metadata: null,
      isRead: false,
      readAt: null,
      deliveredAt: now,
      channel: NotificationChannel.IN_APP,
      createdAt: now,
      updatedAt: now,
    });

    const dispatched = await dispatchService.dispatchToUser({
      userId: 'user-1',
      businessId: 'biz-1',
      outletId: 'outlet-1',
      type: 'low_stock',
      title: 'Low Stock Alert',
      body: 'Paneer below reorder level',
    });

    expect(dispatched.type).toBe('LOW_STOCK');
    expect(eventEmitter.emit).toHaveBeenCalledTimes(1);
    const [eventName, payload] = eventEmitter.emit.mock.calls[0] as [string, { userId: string }];
    expect(eventName).toBe('notification.created');
    expect(payload.userId).toBe('user-1');
  });

  it('marks notification read and throws NotFoundException when notification belongs to another user', async () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    prisma.notification.findFirst.mockResolvedValueOnce({
      id: 'notif-1',
      userId: 'user-1',
      businessId: 'biz-1',
      outletId: 'outlet-1',
      type: 'BROADCAST',
      title: 'Briefing',
      body: 'Service starts at 6',
      metadata: null,
      isRead: false,
      readAt: null,
      deliveredAt: now,
      channel: NotificationChannel.IN_APP,
      createdAt: now,
      updatedAt: now,
    });
    prisma.notification.update.mockResolvedValueOnce({
      id: 'notif-1',
      userId: 'user-1',
      businessId: 'biz-1',
      outletId: 'outlet-1',
      type: 'BROADCAST',
      title: 'Briefing',
      body: 'Service starts at 6',
      metadata: null,
      isRead: true,
      readAt: now,
      deliveredAt: now,
      channel: NotificationChannel.IN_APP,
      createdAt: now,
      updatedAt: now,
    });

    const read = await notificationsService.markRead('notif-1', actor);
    expect(read.isRead).toBe(true);

    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(notificationsService.markRead('notif-other', actor)).rejects.toThrow(
      NotFoundException,
    );
  });
});
