import type { ReservationStatus } from '../../../generated/prisma/enums.js';
import type { PaginationMeta } from '../../businesses/interfaces/business.interface.js';
import type { ReservationResponseDto } from '../dto/reservation-response.dto.js';

export interface PaginatedReservationsResult {
  items: ReservationResponseDto[];
  meta: PaginationMeta;
}

export interface ReservationFilter {
  page?: number;
  limit?: number;
  date?: string;
  startDate?: string;
  endDate?: string;
  status?: ReservationStatus;
  tableId?: string;
  sectionId?: string;
  waitlistOnly?: boolean;
  search?: string;
}
