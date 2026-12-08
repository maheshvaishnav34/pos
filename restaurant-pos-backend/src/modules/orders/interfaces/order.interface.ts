import type { KotResponseDto, OrderResponseDto } from '../dto/order-response.dto.js';
import type { PaginationMeta } from '../../businesses/interfaces/business.interface.js';

export interface PaginatedOrdersResult {
  items: OrderResponseDto[];
  meta: PaginationMeta;
}

export interface PaginatedKotsResult {
  items: KotResponseDto[];
  meta: PaginationMeta;
}
