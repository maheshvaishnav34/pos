import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BusinessStatus,
  OutletOperationalStatus,
  OutletStatus,
} from '../../../generated/prisma/enums.js';
import type {
  OutletEntity,
  OutletSettingsEntity,
  OutletWithBusiness,
} from '../entities/outlet.entity.js';

export class OutletBusinessRefDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  businessName!: string;

  @ApiProperty()
  businessCode!: string;

  @ApiProperty({ enum: BusinessStatus })
  status!: BusinessStatus;
}

export class OutletResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ example: 'Spice Garden - Indiranagar' })
  outletName!: string;

  @ApiProperty({ example: 'SG_IND_01' })
  outletCode!: string;

  @ApiPropertyOptional({ nullable: true })
  outletType!: string | null;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  address!: string | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  state!: string | null;

  @ApiPropertyOptional({ nullable: true })
  country!: string | null;

  @ApiPropertyOptional({ nullable: true })
  postalCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  gstin!: string | null;

  @ApiPropertyOptional({ nullable: true })
  openingTime!: string | null;

  @ApiPropertyOptional({ nullable: true })
  closingTime!: string | null;

  @ApiPropertyOptional({ nullable: true })
  timezone!: string | null;

  @ApiProperty({ enum: OutletStatus })
  status!: OutletStatus;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ type: OutletBusinessRefDto })
  business?: OutletBusinessRefDto;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class OutletSettingsResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiPropertyOptional({ nullable: true })
  contactEmail!: string | null;

  @ApiPropertyOptional({ nullable: true })
  contactPhone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  address!: string | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  state!: string | null;

  @ApiPropertyOptional({ nullable: true })
  country!: string | null;

  @ApiPropertyOptional({ nullable: true })
  postalCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  openingTime!: string | null;

  @ApiPropertyOptional({ nullable: true })
  closingTime!: string | null;

  @ApiProperty({ example: 'Asia/Kolkata' })
  timezone!: string;

  @ApiPropertyOptional({ nullable: true })
  gstin!: string | null;

  @ApiPropertyOptional({ nullable: true })
  receiptFooter!: string | null;

  @ApiProperty({ enum: OutletOperationalStatus })
  operationalStatus!: OutletOperationalStatus;

  @ApiPropertyOptional({ nullable: true, type: Object })
  preferences!: Record<string, unknown> | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class OutletUserAssignmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  assignedById!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class UserOutletItemDto {
  @ApiProperty({ format: 'uuid' })
  outletId!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty()
  outletName!: string;

  @ApiProperty()
  outletCode!: string;

  @ApiPropertyOptional({ nullable: true })
  outletType!: string | null;

  @ApiProperty({ enum: OutletStatus })
  status!: OutletStatus;

  @ApiProperty()
  assignmentActive!: boolean;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;
}

export function toOutletResponse(outlet: OutletEntity | OutletWithBusiness): OutletResponseDto {
  const business = 'business' in outlet ? outlet.business : undefined;
  return {
    id: outlet.id,
    businessId: outlet.businessId,
    outletName: outlet.name,
    outletCode: outlet.code,
    outletType: outlet.outletType ?? null,
    email: outlet.email ?? null,
    phone: outlet.phone ?? null,
    address: outlet.address ?? null,
    city: outlet.city ?? null,
    state: outlet.state ?? null,
    country: outlet.country ?? null,
    postalCode: outlet.postalCode ?? null,
    gstin: outlet.gstin ?? null,
    openingTime: outlet.openingTime ?? null,
    closingTime: outlet.closingTime ?? null,
    timezone: outlet.timezone ?? null,
    status: outlet.status,
    isActive: outlet.isActive,
    ...(business
      ? {
          business: {
            id: business.id,
            businessName: business.name,
            businessCode: business.code,
            status: business.status,
          },
        }
      : {}),
    createdAt: outlet.createdAt,
    updatedAt: outlet.updatedAt,
  };
}

export function toOutletSettingsResponse(
  settings: OutletSettingsEntity,
): OutletSettingsResponseDto {
  return {
    id: settings.id,
    outletId: settings.outletId,
    contactEmail: settings.contactEmail ?? null,
    contactPhone: settings.contactPhone ?? null,
    address: settings.address ?? null,
    city: settings.city ?? null,
    state: settings.state ?? null,
    country: settings.country ?? null,
    postalCode: settings.postalCode ?? null,
    openingTime: settings.openingTime ?? null,
    closingTime: settings.closingTime ?? null,
    timezone: settings.timezone,
    gstin: settings.gstin ?? null,
    receiptFooter: settings.receiptFooter ?? null,
    operationalStatus: settings.operationalStatus,
    preferences:
      settings.preferences &&
      typeof settings.preferences === 'object' &&
      !Array.isArray(settings.preferences)
        ? settings.preferences
        : null,
    createdAt: settings.createdAt,
    updatedAt: settings.updatedAt,
  };
}
