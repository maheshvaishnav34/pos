import { Module } from '@nestjs/common';
import { ReportGenerationJob } from './report-generation.job.js';
import { SettingsMaintenanceJob } from './settings-maintenance.job.js';
import { StockAlertCheckJob } from './stock-alert-check.job.js';

@Module({
  providers: [ReportGenerationJob, StockAlertCheckJob, SettingsMaintenanceJob],
  exports: [ReportGenerationJob, StockAlertCheckJob, SettingsMaintenanceJob],
})
export class JobsModule {}
