import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ConnectorStatus,
  ConnectorType,
  WebhookDirection,
  WebhookLogStatus,
} from '../../../generated/prisma/enums.js';

export class CreateIntegrationConnectorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  outletId?: string;

  @ApiProperty({ enum: ConnectorType })
  @IsEnum(ConnectorType)
  connectorType!: ConnectorType;

  @ApiProperty({ example: 'SWIGGY' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  platform!: string;

  @ApiPropertyOptional({ enum: ConnectorStatus, default: ConnectorStatus.ACTIVE })
  @IsOptional()
  @IsEnum(ConnectorStatus)
  status?: ConnectorStatus;

  @ApiProperty({
    description: 'Connector credentials/settings object (stored encrypted at rest via AES-256-GCM)',
    example: { apiKey: 'secret-key', restaurantId: 'REST-123' },
  })
  @IsObject()
  config!: Record<string, unknown>;
}

export class UpdateIntegrationConnectorDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  outletId?: string | null;

  @ApiPropertyOptional({ enum: ConnectorType })
  @IsOptional()
  @IsEnum(ConnectorType)
  connectorType?: ConnectorType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  platform?: string;

  @ApiPropertyOptional({ enum: ConnectorStatus })
  @IsOptional()
  @IsEnum(ConnectorStatus)
  status?: ConnectorStatus;

  @ApiPropertyOptional({
    description: 'Replacement credentials/settings object (re-encrypted via AES-256-GCM)',
  })
  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class InboundWebhookDto {
  @ApiProperty({ example: 'order.created' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  eventType!: string;

  @ApiProperty({ example: { externalOrderId: 'SWG-9988', total: 450 } })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class ListWebhookLogsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({ enum: WebhookLogStatus })
  @IsOptional()
  @IsEnum(WebhookLogStatus)
  status?: WebhookLogStatus;

  @ApiPropertyOptional({ enum: WebhookDirection })
  @IsOptional()
  @IsEnum(WebhookDirection)
  direction?: WebhookDirection;
}
