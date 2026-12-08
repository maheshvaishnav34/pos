import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  FloorSection,
  Reservation,
  ReservationStatus as ReservationStatusType,
  Table,
  TableStatus as TableStatusType,
} from '../../../generated/prisma/client.js';
import { ReservationStatus, TableStatus } from '../../../generated/prisma/enums.js';

export class FloorSectionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty()
  sortOrder!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional()
  tablesCount?: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class TableSectionSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  sortOrder!: number;
}

export class TableActiveReservationSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  guestName!: string;

  @ApiProperty()
  guestPhone!: string;

  @ApiProperty()
  partySize!: number;

  @ApiProperty()
  scheduledAt!: Date;

  @ApiProperty({ enum: ReservationStatus })
  status!: ReservationStatusType;
}

export class TableResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty({ format: 'uuid' })
  sectionId!: string;

  @ApiProperty()
  tableNumber!: string;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiProperty()
  capacity!: number;

  @ApiProperty()
  minCapacity!: number;

  @ApiProperty({ enum: TableStatus })
  status!: TableStatusType;

  @ApiPropertyOptional({ nullable: true })
  shape!: string | null;

  @ApiPropertyOptional({ nullable: true })
  positionX!: number | null;

  @ApiPropertyOptional({ nullable: true })
  positionY!: number | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ type: TableSectionSummaryDto })
  section?: TableSectionSummaryDto;

  @ApiPropertyOptional({ type: TableActiveReservationSummaryDto, nullable: true })
  currentReservation?: TableActiveReservationSummaryDto | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export type FloorSectionWithCount = FloorSection & {
  _count?: {
    tables: number;
  };
};

export type TableWithRelations = Table & {
  section?: {
    id: string;
    name: string;
    sortOrder: number;
  };
  reservations?: Array<
    Pick<Reservation, 'id' | 'guestName' | 'guestPhone' | 'partySize' | 'scheduledAt' | 'status'>
  >;
};

export function toFloorSectionResponse(section: FloorSectionWithCount): FloorSectionResponseDto {
  return {
    id: section.id,
    outletId: section.outletId,
    name: section.name,
    description: section.description ?? null,
    sortOrder: section.sortOrder,
    isActive: section.isActive,
    ...(section._count !== undefined ? { tablesCount: section._count.tables } : {}),
    createdAt: section.createdAt,
    updatedAt: section.updatedAt,
  };
}

export function toTableResponse(table: TableWithRelations): TableResponseDto {
  const activeRes = table.reservations?.[0] ?? null;
  return {
    id: table.id,
    outletId: table.outletId,
    sectionId: table.sectionId,
    tableNumber: table.tableNumber,
    displayName: table.displayName ?? null,
    capacity: table.capacity,
    minCapacity: table.minCapacity,
    status: table.status,
    shape: table.shape ?? null,
    positionX: table.positionX ?? null,
    positionY: table.positionY ?? null,
    isActive: table.isActive,
    ...(table.section
      ? {
          section: {
            id: table.section.id,
            name: table.section.name,
            sortOrder: table.section.sortOrder,
          },
        }
      : {}),
    ...(table.reservations !== undefined
      ? {
          currentReservation: activeRes
            ? {
                id: activeRes.id,
                guestName: activeRes.guestName,
                guestPhone: activeRes.guestPhone,
                partySize: activeRes.partySize,
                scheduledAt: activeRes.scheduledAt,
                status: activeRes.status,
              }
            : null,
        }
      : {}),
    createdAt: table.createdAt,
    updatedAt: table.updatedAt,
  };
}
