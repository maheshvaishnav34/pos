import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Prisma,
  type Reservation,
  type ReservationStatus as ReservationStatusType,
  type TableStatus as TableStatusType,
} from '../../../generated/prisma/client.js';
import { ReservationStatus, TableStatus } from '../../../generated/prisma/enums.js';

export class ReservationTableSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  tableNumber!: string;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiProperty()
  capacity!: number;

  @ApiProperty({ enum: TableStatus })
  status!: TableStatusType;

  @ApiProperty({ format: 'uuid' })
  sectionId!: string;
}

export class ReservationCaptainSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  username!: string;
}

export class ReservationResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  tableId!: string | null;

  @ApiProperty()
  guestName!: string;

  @ApiProperty()
  guestPhone!: string;

  @ApiPropertyOptional({ nullable: true })
  guestEmail!: string | null;

  @ApiProperty()
  partySize!: number;

  @ApiProperty()
  scheduledAt!: Date;

  @ApiProperty()
  expectedDurationMinutes!: number;

  @ApiProperty({ enum: ReservationStatus })
  status!: ReservationStatusType;

  @ApiPropertyOptional({ example: '500.00', nullable: true })
  depositAmount!: string | null;

  @ApiProperty()
  depositPaid!: boolean;

  @ApiPropertyOptional({ nullable: true })
  specialRequest!: string | null;

  @ApiPropertyOptional({ nullable: true })
  internalNotes!: string | null;

  @ApiPropertyOptional({ nullable: true })
  confirmedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  seatedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  completedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelledAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  cancelReason!: string | null;

  @ApiPropertyOptional({ nullable: true })
  noShowAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  waitlistPosition!: number | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  assignedCaptainId!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  createdById!: string | null;

  @ApiPropertyOptional({ type: ReservationTableSummaryDto, nullable: true })
  table?: ReservationTableSummaryDto | null;

  @ApiPropertyOptional({ type: ReservationCaptainSummaryDto, nullable: true })
  assignedCaptain?: ReservationCaptainSummaryDto | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export type ReservationWithRelations = Reservation & {
  table?: {
    id: string;
    tableNumber: string;
    displayName: string | null;
    capacity: number;
    status: TableStatusType;
    sectionId: string;
  } | null;
  assignedCaptain?: {
    id: string;
    name: string;
    username: string;
  } | null;
};

export function toReservationResponse(
  reservation: ReservationWithRelations,
): ReservationResponseDto {
  return {
    id: reservation.id,
    outletId: reservation.outletId,
    tableId: reservation.tableId ?? null,
    guestName: reservation.guestName,
    guestPhone: reservation.guestPhone,
    guestEmail: reservation.guestEmail ?? null,
    partySize: reservation.partySize,
    scheduledAt: reservation.scheduledAt,
    expectedDurationMinutes: reservation.expectedDurationMinutes,
    status: reservation.status,
    depositAmount:
      reservation.depositAmount !== null && reservation.depositAmount !== undefined
        ? new Prisma.Decimal(reservation.depositAmount.toString()).toFixed(2)
        : null,
    depositPaid: reservation.depositPaid,
    specialRequest: reservation.specialRequest ?? null,
    internalNotes: reservation.internalNotes ?? null,
    confirmedAt: reservation.confirmedAt ?? null,
    seatedAt: reservation.seatedAt ?? null,
    completedAt: reservation.completedAt ?? null,
    cancelledAt: reservation.cancelledAt ?? null,
    cancelReason: reservation.cancelReason ?? null,
    noShowAt: reservation.noShowAt ?? null,
    waitlistPosition: reservation.waitlistPosition ?? null,
    assignedCaptainId: reservation.assignedCaptainId ?? null,
    createdById: reservation.createdById ?? null,
    ...(reservation.table !== undefined
      ? {
          table: reservation.table
            ? {
                id: reservation.table.id,
                tableNumber: reservation.table.tableNumber,
                displayName: reservation.table.displayName ?? null,
                capacity: reservation.table.capacity,
                status: reservation.table.status,
                sectionId: reservation.table.sectionId,
              }
            : null,
        }
      : {}),
    ...(reservation.assignedCaptain !== undefined
      ? {
          assignedCaptain: reservation.assignedCaptain
            ? {
                id: reservation.assignedCaptain.id,
                name: reservation.assignedCaptain.name,
                username: reservation.assignedCaptain.username,
              }
            : null,
        }
      : {}),
    createdAt: reservation.createdAt,
    updatedAt: reservation.updatedAt,
  };
}
