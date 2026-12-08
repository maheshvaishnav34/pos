import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WsException,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { Server, Socket } from 'socket.io';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { JoinKitchenRoomDto, LeaveKitchenRoomDto } from './dto/join-kitchen-room.dto.js';
import {
  buildUserRoom,
  type KotNewEventPayload,
  type KotStatusChangedEventPayload,
  type NotificationNewEventPayload,
  type OrderStatusChangedEventPayload,
  type PaymentCompletedEventPayload,
  type TableStatusChangedEventPayload,
} from './dto/kot-event.dto.js';
import {
  KitchenGatewayService,
  type JoinedKitchenRoomResult,
  type LeftKitchenRoomResult,
} from './kitchen.gateway.service.js';

interface SocketWithAuthData extends Socket {
  data: {
    user?: AuthenticatedUser;
  };
}

function validateWsPayload<T extends object>(cls: new () => T, rawBody: unknown): T {
  const instance = plainToInstance(cls, rawBody ?? {});
  const errors = validateSync(instance, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    const firstMsg = Object.values(errors[0].constraints ?? {})[0] ?? 'Invalid WebSocket payload';
    throw new WsException(firstMsg);
  }
  return instance;
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class KitchenGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(KitchenGateway.name);

  constructor(private readonly gatewayService: KitchenGatewayService) {}

  afterInit(server: Server): void {
    this.gatewayService.setServer(server);

    server.use((socket, next) => {
      const token = this.gatewayService.extractTokenFromHandshake(socket.handshake);
      this.gatewayService
        .authenticateSocketToken(token)
        .then((user) => {
          (socket as SocketWithAuthData).data.user = user;
          next();
        })
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : 'Unauthorized';
          next(new Error(message));
        });
    });

    this.logger.log('Kitchen WebSocket gateway initialized with JWT handshake guard');
  }

  async handleConnection(client: SocketWithAuthData): Promise<void> {
    if (client.data.user) {
      if (typeof client.join === 'function') {
        await client.join(buildUserRoom(client.data.user.id));
      }
      return;
    }

    try {
      const token = this.gatewayService.extractTokenFromHandshake(client.handshake);
      client.data.user = await this.gatewayService.authenticateSocketToken(token);
      if (typeof client.join === 'function') {
        await client.join(buildUserRoom(client.data.user.id));
      }
    } catch {
      client.emit('error', { message: 'Unauthorized WebSocket connection' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: SocketWithAuthData): Promise<void> {
    await this.gatewayService.handleSocketDisconnect(client.id);
  }

  @SubscribeMessage('kitchen:join')
  async handleJoinRoom(
    @ConnectedSocket() client: SocketWithAuthData,
    @MessageBody() rawBody: unknown,
  ): Promise<JoinedKitchenRoomResult> {
    if (!client.data.user) {
      throw new WsException('Unauthorized socket client');
    }
    const dto = validateWsPayload(JoinKitchenRoomDto, rawBody);
    return this.gatewayService.joinRoom(client, client.data.user, dto);
  }

  @SubscribeMessage('kitchen:leave')
  async handleLeaveRoom(
    @ConnectedSocket() client: SocketWithAuthData,
    @MessageBody() rawBody: unknown,
  ): Promise<LeftKitchenRoomResult> {
    if (!client.data.user) {
      throw new WsException('Unauthorized socket client');
    }
    const dto = validateWsPayload(LeaveKitchenRoomDto, rawBody);
    return this.gatewayService.leaveRoom(client, dto);
  }

  @SubscribeMessage('notifications:join')
  async handleJoinUserNotificationRoom(
    @ConnectedSocket() client: SocketWithAuthData,
  ): Promise<{ joined: true; room: string }> {
    if (!client.data.user) {
      throw new WsException('Unauthorized socket client');
    }
    const room = buildUserRoom(client.data.user.id);
    if (typeof client.join === 'function') {
      await client.join(room);
    }
    return { joined: true, room };
  }

  @OnEvent('kot.created')
  async onKotCreated(payload: KotNewEventPayload): Promise<void> {
    await this.gatewayService.broadcastKotNew(payload);
  }

  @OnEvent('kot.accepted')
  @OnEvent('kot.preparing')
  @OnEvent('kot.ready')
  @OnEvent('kot.bumped')
  @OnEvent('kot.rejected')
  @OnEvent('kot.refired')
  onKotStatusChanged(payload: KotStatusChangedEventPayload): void {
    this.gatewayService.broadcastKotStatusChanged(payload);
  }

  @OnEvent('order.confirmed')
  @OnEvent('order.preparing')
  @OnEvent('order.ready')
  @OnEvent('order.served')
  @OnEvent('order.completed')
  @OnEvent('order.cancelled')
  @OnEvent('order.voided')
  onOrderStatusChanged(payload: OrderStatusChangedEventPayload): void {
    this.gatewayService.broadcastOrderStatusChanged(payload);
  }

  @OnEvent('table.status_changed')
  onTableStatusChanged(payload: TableStatusChangedEventPayload): void {
    this.gatewayService.broadcastTableStatusChanged(payload);
  }

  @OnEvent('payment.completed')
  onPaymentCompleted(payload: PaymentCompletedEventPayload): void {
    this.gatewayService.broadcastPaymentCompleted(payload);
  }

  @OnEvent('notification.created')
  onNotificationCreated(payload: NotificationNewEventPayload): void {
    this.gatewayService.broadcastNotificationNew(payload);
  }
}
