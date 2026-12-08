import type { TableStatus } from '../../../generated/prisma/enums.js';
import type { FloorSectionResponseDto, TableResponseDto } from '../dto/table-response.dto.js';

export interface TableDeletionResult {
  deactivated: true;
  id: string;
  outletId: string;
}

export interface SectionDeletionResult {
  deleted: true;
  id: string;
  outletId: string;
}

export interface TableListFilter {
  sectionId?: string;
  status?: TableStatus;
  isActive?: boolean;
  search?: string;
}

export type FloorSectionListResult = FloorSectionResponseDto[];
export type TableListResult = TableResponseDto[];
