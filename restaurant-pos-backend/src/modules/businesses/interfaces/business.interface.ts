import type { BusinessStatus } from '../../../generated/prisma/enums.js';
import type { BusinessResponseDto } from '../dto/business-response.dto.js';

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedBusinessesResult {
  items: BusinessResponseDto[];
  meta: PaginationMeta;
}

export interface BusinessUserRemovalResult {
  removed: true;
  businessId: string;
  userId: string;
}

export interface BusinessListFilter {
  page?: number;
  limit?: number;
  search?: string;
  status?: BusinessStatus;
  businessType?: string;
  city?: string;
  country?: string;
  isActive?: boolean;
}
