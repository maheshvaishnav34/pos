import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import type {
  AuthenticatedUser,
  JwtAccessPayload,
} from '../../common/interfaces/authenticated-user.interface.js';
import { isRecord } from '../../common/utils/env.util.js';
import { authConfig } from '../../config/auth.config.js';
import { PrismaService } from '../../database/prisma.service.js';
import { UserStatus } from '../../generated/prisma/enums.js';
import { TenantAuthorizationService } from '../../modules/authorization/tenant-authorization.service.js';
import { KitchenService } from '../../modules/kitchen/kitchen.service.js';
import type { JoinKitchenRoomDto, LeaveKitchenRoomDto } from './dto/join-kitchen-room.dto.js';
import {
  buildOutletRoom,
  buildStationRoom,
  buildUserRoom,
  type KotNewEventPayload,
  type KotStatusChangedEventPayload,
  type NotificationNewEventPayload,
  type OrderStatusChangedEventPayload,
  type PaymentCompletedEventPayload,
  type TableStatusChangedEventPayload,
} from './dto/kot-event.dto.js';

export interface SocketHandshakeLike {
  auth?: unknown;
  headers?: Record<string, unknown>;
  query?: Record<string, unknown>;
}

export interface JoinedKitchenRoomResult {
  joined: true;
  outletId: string;
  stationCode: string | null;
  rooms: string[];
  sessionId: string | null;
}

export interface LeftKitchenRoomResult {
  left: true;
  outletId: string;
  rooms: string[];
}

const KITCHEN_VIEW_PERMISSIONS = [
  'kitchen.view_kot',
  'kitchen.stations.view',
  'orders.view',
  'pos.view',
];

@Injectable()
export class KitchenGatewayService {
  private readonly logger = new Logger(KitchenGatewayService.name);
  private server: Server | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Inject(authConfig.KEY)
    private readonly authCfg: ConfigType<typeof authConfig>,
    private readonly tenantAuth: TenantAuthorizationService,
    private readonly kitchenService: KitchenService,
  ) {}

  setServer(server: Server): void {
    this.server = server;
  }

  extractTokenFromHandshake(handshake: SocketHandshakeLike): string | null {
    const headers = handshake.headers ?? {};
    const authHeader = headers.authorization ?? headers.Authorization;
    if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
      const trimmed = authHeader.trim();
      const parts = trimmed.split(/\s+/);
      if (parts.length === 2 && parts[0].toLowerCase() === 'bearer' && parts[1]) {
        return parts[1].trim();
      }
      if (parts.length === 1 && parts[0]) {
        return parts[0];
      }
    }

    if (isRecord(handshake.auth) && typeof handshake.auth.token === 'string') {
      const token = handshake.auth.token.trim();
      if (token.length > 0) {
        return token.toLowerCase().startsWith('bearer ') ? token.slice(7).trim() : token;
      }
    }

    const query = handshake.query ?? {};
    const queryToken = query.token ?? query.accessToken;
    if (typeof queryToken === 'string' && queryToken.trim().length > 0) {
      const trimmed = queryToken.trim();
      return trimmed.toLowerCase().startsWith('bearer ') ? trimmed.slice(7).trim() : trimmed;
    }

    return null;
  }

  async authenticateSocketToken(token: string | null): Promise<AuthenticatedUser> {
    if (!token) {
      throw new UnauthorizedException('WebSocket authentication token is missing');
    }

    let payload: JwtAccessPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret: this.authCfg.jwtAccessSecret,
        issuer: this.authCfg.jwtIssuer,
        audience: this.authCfg.jwtAudience,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired WebSocket authentication token');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Invalid WebSocket token type');
    }

    const loaded = await this.tenantAuth.loadAuthenticatedUser(payload.sub);
    if (!loaded) {
      throw new UnauthorizedException('Authenticated user no longer exists');
    }

    if (loaded.user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is inactive or suspended');
    }

    const currentPasswordTimestamp = loaded.passwordChangedAt?.getTime() ?? 0;
    if ((payload.pwdUpdatedAt ?? 0) !== currentPasswordTimestamp) {
      throw new UnauthorizedException('Session invalidated after password change');
    }

    return loaded.user;
  }

  async joinRoom(
    client: Pick<Socket, 'id' | 'join'>,
    actor: AuthenticatedUser,
    dto: JoinKitchenRoomDto,
  ): Promise<JoinedKitchenRoomResult> {
    if (
      !actor.isSuperAdmin &&
      !KITCHEN_VIEW_PERMISSIONS.some((perm) => actor.permissions.includes(perm))
    ) {
      throw new WsException('You do not have permission to join kitchen display rooms');
    }

    try {
      await this.tenantAuth.assertCanAccessOutlet(actor, dto.outletId);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Outlet access denied';
      throw new WsException(msg);
    }

    const outletRoom = buildOutletRoom(dto.outletId);
    const rooms = [outletRoom];
    let stationId: string | null = null;
    const normalizedStationCode = dto.stationCode?.trim().toUpperCase() || null;

    if (normalizedStationCode) {
      rooms.push(buildStationRoom(dto.outletId, normalizedStationCode));
      const stationDelegate = (
        this.prisma as unknown as {
          kitchenStation?: { findFirst?: (args: unknown) => Promise<{ id: string } | null> };
        }
      ).kitchenStation;
      if (stationDelegate?.findFirst) {
        const station = await stationDelegate.findFirst({
          where: { outletId: dto.outletId, code: normalizedStationCode },
          select: { id: true },
        });
        stationId = station?.id ?? null;
      }
    }

    await client.join(rooms);

    let sessionId: string | null = null;
    try {
      const sessionDelegate = (
        this.prisma as unknown as {
          kitchenDisplaySession?: { create?: (args: unknown) => Promise<{ id: string }> };
        }
      ).kitchenDisplaySession;
      if (sessionDelegate?.create) {
        const session = await sessionDelegate.create({
          data: {
            outletId: dto.outletId,
            stationId,
            deviceId: dto.deviceId,
            socketId: client.id,
            connectedAt: new Date(),
          },
        });
        sessionId = session.id;
      }
    } catch (error) {
      this.logger.warn(
        `Failed to record KDS session diagnostics for socket ${client.id}: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }

    return {
      joined: true,
      outletId: dto.outletId,
      stationCode: normalizedStationCode,
      rooms,
      sessionId,
    };
  }

  async leaveRoom(
    client: Pick<Socket, 'id' | 'leave' | 'rooms'>,
    dto: LeaveKitchenRoomDto,
  ): Promise<LeftKitchenRoomResult> {
    const outletRoom = buildOutletRoom(dto.outletId);
    const leftRooms: string[] = [outletRoom];

    await client.leave(outletRoom);

    if (dto.stationCode) {
      const stationRoom = buildStationRoom(dto.outletId, dto.stationCode);
      leftRooms.push(stationRoom);
      await client.leave(stationRoom);
    } else if (client.rooms) {
      const stationPrefix = `${outletRoom}:station:`;
      for (const room of client.rooms) {
        if (room.startsWith(stationPrefix)) {
          leftRooms.push(room);
          await client.leave(room);
        }
      }
    }

    try {
      const sessionDelegate = (
        this.prisma as unknown as {
          kitchenDisplaySession?: { updateMany?: (args: unknown) => Promise<unknown> };
        }
      ).kitchenDisplaySession;
      if (sessionDelegate?.updateMany) {
        await sessionDelegate.updateMany({
          where: {
            socketId: client.id,
            outletId: dto.outletId,
            disconnectedAt: null,
          },
          data: { disconnectedAt: new Date() },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Failed to update KDS session on leave for socket ${client.id}: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }

    return {
      left: true,
      outletId: dto.outletId,
      rooms: leftRooms,
    };
  }

  async handleSocketDisconnect(socketId: string): Promise<void> {
    try {
      const sessionDelegate = (
        this.prisma as unknown as {
          kitchenDisplaySession?: { updateMany?: (args: unknown) => Promise<unknown> };
        }
      ).kitchenDisplaySession;
      if (sessionDelegate?.updateMany) {
        await sessionDelegate.updateMany({
          where: {
            socketId,
            disconnectedAt: null,
          },
          data: { disconnectedAt: new Date() },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Failed to close KDS session on disconnect for socket ${socketId}: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }
  }

  async broadcastKotNew(payload: KotNewEventPayload): Promise<string[]> {
    const routing = await this.kitchenService.resolveTargetStationsForKot(
      payload.outletId,
      payload.stationCode,
      payload.items.map((item) => item.categoryId),
    );

    const targetRooms =
      routing.stationCodes.length > 0
        ? routing.stationCodes.map((code) => buildStationRoom(payload.outletId, code))
        : [buildOutletRoom(payload.outletId)];

    if (!this.server) {
      return targetRooms;
    }

    if (routing.stationCodes.length > 0) {
      for (const stationCode of routing.stationCodes) {
        const room = buildStationRoom(payload.outletId, stationCode);
        this.server.to(room).emit('kot:new', {
          kotId: payload.kotId,
          kotNumber: payload.kotNumber,
          outletId: payload.outletId,
          stationCode,
          items: payload.items,
          orderId: payload.orderId,
          orderNumber: payload.orderNumber,
          tableNumber: payload.tableNumber,
          orderType: payload.orderType,
          createdAt: payload.createdAt,
        });
      }
    } else {
      const defaultRoom = buildOutletRoom(payload.outletId);
      this.server.to(defaultRoom).emit('kot:new', {
        kotId: payload.kotId,
        kotNumber: payload.kotNumber,
        outletId: payload.outletId,
        stationCode: payload.stationCode ?? null,
        items: payload.items,
        orderId: payload.orderId,
        orderNumber: payload.orderNumber,
        tableNumber: payload.tableNumber,
        orderType: payload.orderType,
        createdAt: payload.createdAt,
      });
    }

    return targetRooms;
  }

  broadcastKotStatusChanged(payload: KotStatusChangedEventPayload): void {
    if (!this.server) {
      return;
    }

    const rooms = [buildOutletRoom(payload.outletId)];
    if (payload.stationCode) {
      rooms.push(buildStationRoom(payload.outletId, payload.stationCode));
    }

    this.server.to(rooms).emit('kot:status_changed', {
      kotId: payload.kotId,
      ...(payload.kotNumber ? { kotNumber: payload.kotNumber } : {}),
      status: payload.status,
      ...(payload.stationCode !== undefined ? { stationCode: payload.stationCode } : {}),
      ...(payload.rejectReason !== undefined ? { rejectReason: payload.rejectReason } : {}),
      updatedAt: payload.updatedAt,
    });
  }

  broadcastOrderStatusChanged(payload: OrderStatusChangedEventPayload): void {
    if (!this.server) {
      return;
    }

    const outletRoom = buildOutletRoom(payload.outletId);
    this.server.to(outletRoom).emit('order:status_changed', {
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      status: payload.status,
      updatedAt: payload.updatedAt,
    });
  }

  broadcastTableStatusChanged(payload: TableStatusChangedEventPayload): void {
    if (!this.server) {
      return;
    }

    const outletRoom = buildOutletRoom(payload.outletId);
    this.server.to(outletRoom).emit('table:status_changed', {
      tableId: payload.tableId,
      tableNumber: payload.tableNumber ?? null,
      status: payload.status,
    });
  }

  broadcastPaymentCompleted(payload: PaymentCompletedEventPayload): void {
    if (!this.server) {
      return;
    }

    const outletRoom = buildOutletRoom(payload.outletId);
    this.server.to(outletRoom).emit('payment:completed', {
      paymentId: payload.paymentId,
      orderId: payload.orderId,
      orderNumber: payload.orderNumber,
      outletId: payload.outletId,
      paymentMethod: payload.paymentMethod,
      status: payload.status,
      amount: payload.amount,
      paidAmount: payload.paidAmount,
      balanceDue: payload.balanceDue,
      orderCompleted: payload.orderCompleted,
      processedAt: payload.processedAt,
    });
  }

  broadcastNotificationNew(payload: NotificationNewEventPayload): void {
    if (!this.server) {
      return;
    }

    const userRoom = buildUserRoom(payload.userId);
    this.server.to(userRoom).emit('notification:new', {
      id: payload.id,
      userId: payload.userId,
      businessId: payload.businessId,
      outletId: payload.outletId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      channel: payload.channel,
      metadata: payload.metadata ?? null,
      createdAt: payload.createdAt,
    });
  }
}
