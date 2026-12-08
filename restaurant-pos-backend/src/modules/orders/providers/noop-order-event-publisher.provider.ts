import { Injectable } from '@nestjs/common';
import type {
  OrderDomainEventName,
  OrderEventPublisherPort,
} from '../interfaces/order-events.interface.js';

@Injectable()
export class NoopOrderEventPublisher implements OrderEventPublisherPort {
  publish(_eventName: OrderDomainEventName, _payload: Record<string, unknown>): void {
    // Domain event bridge placeholder for Step 8 (@nestjs/event-emitter + WebSocket gateway)
  }
}
