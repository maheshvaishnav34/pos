import { Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type {
  OrderDomainEventName,
  OrderEventPublisherPort,
} from '../interfaces/order-events.interface.js';

@Injectable()
export class EventEmitterOrderEventPublisher implements OrderEventPublisherPort {
  constructor(@Optional() private readonly eventEmitter?: EventEmitter2) {}

  publish(eventName: OrderDomainEventName, payload: Record<string, unknown>): void {
    this.eventEmitter?.emit(eventName, payload);
  }
}
