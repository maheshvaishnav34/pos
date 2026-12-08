import { Module } from '@nestjs/common';
import { ConsolidatedCacheService } from './cache/consolidated-cache.service.js';
import { ConsolidatedController } from './consolidated.controller.js';
import { ConsolidatedService } from './consolidated.service.js';

@Module({
  controllers: [ConsolidatedController],
  providers: [ConsolidatedCacheService, ConsolidatedService],
  exports: [ConsolidatedCacheService, ConsolidatedService],
})
export class ConsolidatedModule {}
