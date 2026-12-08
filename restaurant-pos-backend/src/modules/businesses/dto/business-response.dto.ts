import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessStatus } from '../../../generated/prisma/enums.js';
import type {
  BusinessEntity,
  BusinessSettingsEntity,
  BusinessWithCounts,
} from '../entities/business.entity.js';

export class BusinessResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Spice Garden Hospitality' })
  businessName!: string;

  @ApiPropertyOptional({ nullable: true })
  legalName!: string | null;

  @ApiProperty({ example: 'SPICE_GARDEN' })
  businessCode!: string;

  @ApiPropertyOptional({ nullable: true })
  businessType!: string | null;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  website!: string | null;

  @ApiPropertyOptional({ nullable: true })
  logo!: string | null;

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
  taxRegistrationNumber!: string | null;

  @ApiProperty({ enum: BusinessStatus })
  status!: BusinessStatus;

  @ApiProperty()
  isActive!: boolean;

  @ApiPropertyOptional({ example: 3 })
  outletsCount?: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class BusinessSettingsResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiPropertyOptional({ nullable: true })
  displayName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  logo!: string | null;

  @ApiPropertyOptional({ nullable: true })
  contactEmail!: string | null;

  @ApiPropertyOptional({ nullable: true })
  contactPhone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  website!: string | null;

  @ApiPropertyOptional({ nullable: true })
  registeredAddress!: string | null;

  @ApiPropertyOptional({ nullable: true })
  city!: string | null;

  @ApiPropertyOptional({ nullable: true })
  state!: string | null;

  @ApiPropertyOptional({ nullable: true })
  country!: string | null;

  @ApiPropertyOptional({ nullable: true })
  postalCode!: string | null;

  @ApiProperty({ example: 'INR' })
  defaultCurrency!: string;

  @ApiProperty({ example: 'Asia/Kolkata' })
  timezone!: string;

  @ApiPropertyOptional({ nullable: true })
  taxRegistrationNumber!: string | null;

  @ApiPropertyOptional({ nullable: true })
  taxRegistrationLabel!: string | null;

  @ApiPropertyOptional({ nullable: true, type: Object })
  preferences!: Record<string, unknown> | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class BusinessUserAssignmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  businessId!: string;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  isOwner!: boolean;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export function toBusinessResponse(
  business: BusinessEntity | BusinessWithCounts,
): BusinessResponseDto {
  const counts = '_count' in business ? business._count : undefined;
  return {
    id: business.id,
    businessName: business.name,
    legalName: business.legalName ?? null,
    businessCode: business.code,
    businessType: business.businessType ?? null,
    email: business.email ?? null,
    phone: business.phone ?? null,
    website: business.website ?? null,
    logo: business.logo ?? null,
    address: business.address ?? null,
    city: business.city ?? null,
    state: business.state ?? null,
    country: business.country ?? null,
    postalCode: business.postalCode ?? null,
    taxRegistrationNumber: business.taxRegistrationNumber ?? null,
    status: business.status,
    isActive: business.isActive,
    ...(counts ? { outletsCount: counts.outlets } : {}),
    createdAt: business.createdAt,
    updatedAt: business.updatedAt,
  };
}

export function toBusinessSettingsResponse(
  settings: BusinessSettingsEntity,
): BusinessSettingsResponseDto {
  return {
    id: settings.id,
    businessId: settings.businessId,
    displayName: settings.displayName ?? null,
    logo: settings.logo ?? null,
    contactEmail: settings.contactEmail ?? null,
    contactPhone: settings.contactPhone ?? null,
    website: settings.website ?? null,
    registeredAddress: settings.registeredAddress ?? null,
    city: settings.city ?? null,
    state: settings.state ?? null,
    country: settings.country ?? null,
    postalCode: settings.postalCode ?? null,
    defaultCurrency: settings.defaultCurrency,
    timezone: settings.timezone,
    taxRegistrationNumber: settings.taxRegistrationNumber ?? null,
    taxRegistrationLabel: settings.taxRegistrationLabel ?? null,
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
