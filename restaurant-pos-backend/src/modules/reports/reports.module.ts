import { Module } from '@nestjs/common';
import { CustomerReportService } from './customers/customer-report.service.js';
import { DayEndController } from './day-end/day-end.controller.js';
import { DayEndService } from './day-end/day-end.service.js';
import { ReportExportService } from './exports/report-export.service.js';
import { FinanceReportService } from './finance/finance-report.service.js';
import { InventoryReportService } from './inventory/inventory-report.service.js';
import { MenuPerformanceService } from './menu/menu-performance.service.js';
import { PaymentReportService } from './payments/payment-report.service.js';
import { ReportsController } from './reports.controller.js';
import { SalesReportService } from './sales/sales-report.service.js';
import { StaffAuditReportService } from './staff/staff-audit-report.service.js';

@Module({
  controllers: [ReportsController, DayEndController],
  providers: [
    SalesReportService,
    PaymentReportService,
    InventoryReportService,
    MenuPerformanceService,
    CustomerReportService,
    StaffAuditReportService,
    FinanceReportService,
    DayEndService,
    ReportExportService,
  ],
  exports: [
    SalesReportService,
    PaymentReportService,
    InventoryReportService,
    MenuPerformanceService,
    CustomerReportService,
    StaffAuditReportService,
    FinanceReportService,
    DayEndService,
    ReportExportService,
  ],
})
export class ReportsModule {}
