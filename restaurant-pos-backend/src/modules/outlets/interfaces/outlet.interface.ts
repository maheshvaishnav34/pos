import type { OutletStatus } from '../../../generated/prisma/enums.js';
import type { PaginationMeta } from '../../businesses/interfaces/business.interface.js';
import type { OutletResponseDto, UserOutletItemDto } from '../dto/outlet-response.dto.js';

export interface PaginatedOutletsResult {
  items: OutletResponseDto[];
  meta: PaginationMeta;
}

export interface OutletUserRemovalResult {
  removed: true;
  outletId: string;
  userId: string;
}

export interface UserOutletsListResult {
  userId: string;
  outlets: UserOutletItemDto[];
}

export interface OutletListFilter {
  page?: number;
  limit?: number;
  search?: string;
  businessId?: string;
  status?: OutletStatus;
  outletType?: string;
  city?: string;
  isActive?: boolean;
}
