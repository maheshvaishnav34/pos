import type { KotResponseDto } from '../../orders/dto/order-response.dto.js';
import type { KitchenStationResponseDto } from '../dto/kitchen-response.dto.js';

export interface KdsBootstrapPayload {
  outletId: string;
  stationCode: string | null;
  station: KitchenStationResponseDto | null;
  activeKots: KotResponseDto[];
  totalActiveCount: number;
  bootstrappedAt: Date;
}
