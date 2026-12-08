export const ORDER_EVENT_PUBLISHER_PORT = Symbol('ORDER_EVENT_PUBLISHER_PORT');

export type OrderDomainEventName =
  | 'order.created'
  | 'order.updated'
  | 'order.confirmed'
  | 'order.preparing'
  | 'order.ready'
  | 'order.served'
  | 'order.completed'
  | 'order.cancelled'
  | 'order.voided'
  | 'kot.created'
  | 'kot.accepted'
  | 'kot.preparing'
  | 'kot.ready'
  | 'kot.bumped'
  | 'kot.rejected'
  | 'kot.refired'
  | 'table.status_changed';

export interface OrderEventPublisherPort {
  publish(eventName: OrderDomainEventName, payload: Record<string, unknown>): Promise<void> | void;
}
