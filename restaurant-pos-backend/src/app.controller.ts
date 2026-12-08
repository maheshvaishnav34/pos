import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from './common/decorators/api-response-message.decorator.js';
import { Public } from './common/decorators/public.decorator.js';
import { AppService } from './app.service.js';

@ApiTags('System')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @Public()
  @ResponseMessage('Service is online')
  @ApiOperation({ summary: 'Root service check' })
  @ApiOkResponse({ description: 'Returns a basic service greeting.' })
  getHello(): string {
    return this.appService.getHello();
  }
}
