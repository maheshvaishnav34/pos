import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ResponseMessage } from '../common/decorators/api-response-message.decorator.js';
import { Public } from '../common/decorators/public.decorator.js';
import { ApiErrorResponseDto } from '../common/dto/api-response.dto.js';
import { HealthCheckApiResponseDto, HealthStatusDto } from './dto/health-response.dto.js';
import { HealthService } from './health.service.js';

@ApiTags('Health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ResponseMessage('Application health status retrieved')
  @ApiOperation({
    summary: 'Health check',
    description: 'Returns application status and database connectivity status.',
  })
  @ApiOkResponse({
    description: 'Application and database are healthy.',
    type: HealthCheckApiResponseDto,
  })
  @ApiServiceUnavailableResponse({
    description: 'Application is degraded because database connectivity check failed.',
    type: ApiErrorResponseDto,
  })
  async check(): Promise<HealthStatusDto> {
    return this.healthService.getHealth();
  }
}
