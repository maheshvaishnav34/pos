import { UnauthorizedException } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import type { Server } from 'socket.io';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { AuthConfig } from '../../../config/auth.config.js';
import type { PrismaService } from '../../../database/prisma.service.js';
import {
  KotStatus,
  OrderStatus,
  OrderType,
  RoleScope,
  TableStatus,
  UserStatus,
} from '../../../generated/prisma/enums.js';
import { KitchenGatewayService } from '../../../gateways/kitchen/kitchen.gateway.service.js';
import type { TenantAuthorizationService } from '../../authorization/tenant-authorization.service.js';
import type { KitchenService } from '../kitchen.service.js';

const BIZ_ID = '11111111-1111-4111-8111-111111111111';
const OUTLET_ID = '22222222-2222-4222-8222-222222222222';
const CAT_GRILL = '33333333-3333-4333-8333-333333333333';

function makeChef(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'chef-1',
    name: 'Head Chef',
    email: 'chef@test.com',
    username: 'chef1',
    phone: null,
    status: UserStatus.ACTIVE,
    isSuperAdmin: false,
    highestHierarchyLevel: 40,
    roles: [
      {
        id: 'role-chef',
        code: 'HEAD_CHEF',
        name: 'Head Chef',
        scope: RoleScope.OUTLET,
        hierarchyLevel: 40,
        businessId: BIZ_ID,
        outletId: OUTLET_ID,
      },
    ],
    permissions: ['orders.view', 'kitchen.view_kot', 'kitchen.manage_kot'],
    businesses: [{ businessId: BIZ_ID, isOwner: false, isActive: true }],
    outlets: [{ outletId: OUTLET_ID, businessId: BIZ_ID, isActive: true }],
    ...overrides,
  };
}

describe('KitchenGatewayService', () => {
  const chef = makeChef();

  function createHarness() {
    const emitMock = vi.fn();
    const toMock = vi.fn().mockReturnValue({ emit: emitMock });
    const mockServer = { to: toMock } as unknown as Server;

    const prisma = {
      kitchenStation: { findFirst: vi.fn().mockResolvedValue({ id: 'st-1' }) },
      kitchenDisplaySession: {
        create: vi.fn().mockResolvedValue({ id: 'sess-1' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const jwtService = { verifyAsync: vi.fn() };
    const authCfg: AuthConfig = {
      jwtAccessSecret: 'test-access-secret',
      jwtRefreshSecret: 'test-refresh-secret',
      jwtIssuer: 'restaurant-pos-backend',
      jwtAudience: 'restaurant-pos-api',
      accessTokenTtl: '15m',
      refreshTokenTtl: '7d',
      refreshTokenTtlMs: 7 * 86400 * 1000,
      passwordResetTtlMinutes: 15,
      refreshCookieName: 'refresh_token',
      cookieSecure: false,
      cookieSameSite: 'lax',
      throttleTtlMs: 60000,
      throttleLimit: 100,
      authThrottleLimit: 10,
    };
    const tenantAuth = {
      loadAuthenticatedUser: vi.fn().mockResolvedValue({ user: chef, passwordChangedAt: null }),
      assertCanAccessOutlet: vi.fn().mockResolvedValue(undefined),
    };
    const kitchenService = {
      resolveTargetStationsForKot: vi.fn(),
    };

    const service = new KitchenGatewayService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      authCfg,
      tenantAuth as unknown as TenantAuthorizationService,
      kitchenService as unknown as KitchenService,
    );
    service.setServer(mockServer);

    return { service, emitMock, toMock, prisma, jwtService, tenantAuth, kitchenService };
  }

  it('extracts JWT from Authorization header or query param and authenticates active socket clients', async () => {
    const { service, jwtService } = createHarness();

    expect(
      service.extractTokenFromHandshake({
        headers: { authorization: 'Bearer header-jwt-123' },
      }),
    ).toBe('header-jwt-123');
    expect(
      service.extractTokenFromHandshake({
        query: { token: 'query-jwt-456' },
      }),
    ).toBe('query-jwt-456');

    jwtService.verifyAsync.mockResolvedValue({ sub: 'chef-1', type: 'access', pwdUpdatedAt: 0 });
    const authed = await service.authenticateSocketToken('valid-token');
    expect(authed.id).toBe('chef-1');

    await expect(service.authenticateSocketToken(null)).rejects.toThrow(UnauthorizedException);
  });

  it('joins outlet & station rooms, records diagnostic session, and rejects unauthorized room join', async () => {
    const { service, prisma } = createHarness();
    const client = { id: 'sock-1', join: vi.fn().mockResolvedValue(undefined) };

    const joined = await service.joinRoom(client, chef, {
      outletId: OUTLET_ID,
      stationCode: 'TANDOOR',
      deviceId: 'kds-tab-01',
    });

    expect(joined.rooms).toEqual([`outlet:${OUTLET_ID}`, `outlet:${OUTLET_ID}:station:TANDOOR`]);
    expect(client.join).toHaveBeenCalledWith([
      `outlet:${OUTLET_ID}`,
      `outlet:${OUTLET_ID}:station:TANDOOR`,
    ]);
    expect(prisma.kitchenDisplaySession.create).toHaveBeenCalled();

    const noPermUser = makeChef({ permissions: ['tables.view'] });
    await expect(
      service.joinRoom(client, noPermUser, { outletId: OUTLET_ID, deviceId: 'tab-2' }),
    ).rejects.toThrow(WsException);
  });

  it('routes kot:new to matched station room and falls back to default outlet room when unmatched', async () => {
    const { service, toMock, emitMock, kitchenService } = createHarness();
    const baseKot = {
      kotId: 'kot-1',
      kotNumber: 'KOT-0001',
      outletId: OUTLET_ID,
      stationCode: null,
      items: [
        {
          id: 'oi-1',
          menuItemId: 'mi-1',
          categoryId: CAT_GRILL,
          name: 'Paneer Tikka',
          variantName: null,
          quantity: 1,
        },
      ],
      orderId: 'ord-1',
      orderNumber: 'ORD-0001',
      tableNumber: 'T-01',
      orderType: OrderType.DINE_IN,
      createdAt: new Date(),
    };

    kitchenService.resolveTargetStationsForKot.mockResolvedValueOnce({
      stationCodes: ['GRILL'],
      matchedBy: 'CATEGORY',
    });
    const matchedRooms = await service.broadcastKotNew(baseKot);
    expect(matchedRooms).toEqual([`outlet:${OUTLET_ID}:station:GRILL`]);
    expect(toMock).toHaveBeenCalledWith(`outlet:${OUTLET_ID}:station:GRILL`);
    expect(emitMock).toHaveBeenCalledWith(
      'kot:new',
      expect.objectContaining({ kotNumber: 'KOT-0001', stationCode: 'GRILL' }),
    );

    toMock.mockClear();
    emitMock.mockClear();
    kitchenService.resolveTargetStationsForKot.mockResolvedValueOnce({
      stationCodes: [],
      matchedBy: 'DEFAULT_OUTLET',
    });
    const defaultRooms = await service.broadcastKotNew(baseKot);
    expect(defaultRooms).toEqual([`outlet:${OUTLET_ID}`]);
    expect(toMock).toHaveBeenCalledWith(`outlet:${OUTLET_ID}`);
  });

  it('broadcasts kot:status_changed, order:status_changed, and table:status_changed events', () => {
    const { service, toMock, emitMock } = createHarness();
    const updatedAt = new Date();

    service.broadcastKotStatusChanged({
      kotId: 'kot-1',
      status: KotStatus.PREPARING,
      outletId: OUTLET_ID,
      stationCode: 'TANDOOR',
      updatedAt,
    });
    expect(toMock).toHaveBeenCalledWith([
      `outlet:${OUTLET_ID}`,
      `outlet:${OUTLET_ID}:station:TANDOOR`,
    ]);
    expect(emitMock).toHaveBeenCalledWith(
      'kot:status_changed',
      expect.objectContaining({ kotId: 'kot-1', status: KotStatus.PREPARING }),
    );

    service.broadcastOrderStatusChanged({
      orderId: 'ord-1',
      orderNumber: 'ORD-0001',
      status: OrderStatus.READY,
      outletId: OUTLET_ID,
      updatedAt,
    });
    expect(emitMock).toHaveBeenCalledWith(
      'order:status_changed',
      expect.objectContaining({ orderId: 'ord-1', status: OrderStatus.READY }),
    );

    service.broadcastTableStatusChanged({
      tableId: 'tbl-1',
      tableNumber: 'T-01',
      status: TableStatus.AVAILABLE,
      outletId: OUTLET_ID,
    });
    expect(emitMock).toHaveBeenCalledWith('table:status_changed', {
      tableId: 'tbl-1',
      tableNumber: 'T-01',
      status: TableStatus.AVAILABLE,
    });
  });
});
