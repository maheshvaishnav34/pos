import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { CustomerReportService } from './customers/customer-report.service.js';
import type { RequestReportExportDto } from './dto/report-export.dto.js';
import type {
  AuditLogReportQueryDto,
  DateRangeQueryDto,
  HourlySalesQueryDto,
  InventoryMovementReportQueryDto,
  TopItemsReportQueryDto,
} from './dto/reports-query.dto.js';
import { ReportExportService } from './exports/report-export.service.js';
import { FinanceReportService } from './finance/finance-report.service.js';
import { InventoryReportService } from './inventory/inventory-report.service.js';
import { MenuPerformanceService } from './menu/menu-performance.service.js';
import { PaymentReportService } from './payments/payment-report.service.js';
import { SalesReportService } from './sales/sales-report.service.js';
import { StaffAuditReportService } from './staff/staff-audit-report.service.js';

@ApiTags('Reports & Analytics')
@ApiBearerAuth('access-token')
@Controller()
export class ReportsController {
  constructor(
    private readonly salesReport: SalesReportService,
    private readonly paymentReport: PaymentReportService,
    private readonly inventoryReport: InventoryReportService,
    private readonly menuPerformance: MenuPerformanceService,
    private readonly customerReport: CustomerReportService,
    private readonly staffAuditReport: StaffAuditReportService,
    private readonly financeReport: FinanceReportService,
    private readonly reportExport: ReportExportService,
  ) {}

  // ─── Sales Reports ──────────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/sales/summary')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get sales summary for an outlet and date range' })
  getSalesSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesReport.getSummary(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/sales/hourly')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get hourly sales breakdown for a date in outlet timezone' })
  getHourlySales(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: HourlySalesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesReport.getHourly(outletId, query.date, actor);
  }

  @Get('outlets/:outletId/reports/sales/by-category')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get sales grouped by menu category' })
  getSalesByCategory(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesReport.getByCategory(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/sales/by-item')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get sales grouped by menu item' })
  getSalesByItem(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesReport.getByItem(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/sales/by-channel')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get sales grouped by order type / aggregator channel' })
  getSalesByChannel(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.salesReport.getByChannel(outletId, query.from, query.to, actor);
  }

  // ─── Payment Reports ────────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/payments/summary')
  @Permissions('reports.payments')
  @ApiOperation({ summary: 'Get payment collection and refund summary' })
  getPaymentSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.paymentReport.getSummary(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/payments/by-method')
  @Permissions('reports.payments')
  @ApiOperation({ summary: 'Get payments grouped by payment method' })
  getPaymentsByMethod(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.paymentReport.getByMethod(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/payments/cash-variance')
  @Permissions('reports.payments')
  @ApiOperation({ summary: 'Get cashier shift cash variance history' })
  getCashVariance(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.paymentReport.getCashVariance(outletId, query.from, query.to, actor);
  }

  // ─── Inventory Reports ──────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/inventory/stock-status')
  @Permissions('reports.inventory')
  @ApiOperation({ summary: 'Get current outlet stock status and valuation' })
  getInventoryStockStatus(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventoryReport.getStockStatus(outletId, actor);
  }

  @Get('outlets/:outletId/reports/inventory/movement')
  @Permissions('reports.inventory')
  @ApiOperation({ summary: 'Get stock ledger movements for a date range' })
  getInventoryMovement(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: InventoryMovementReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventoryReport.getMovement(
      outletId,
      query.from,
      query.to,
      query.ingredientId,
      actor,
    );
  }

  @Get('outlets/:outletId/reports/inventory/low-stock')
  @Permissions('reports.inventory')
  @ApiOperation({ summary: 'Get low-stock ingredients and open alerts' })
  getInventoryLowStock(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventoryReport.getLowStock(outletId, actor);
  }

  @Get('outlets/:outletId/reports/inventory/purchase-register')
  @Permissions('reports.inventory')
  @ApiOperation({ summary: 'Get purchase order & GRN register' })
  getPurchaseRegister(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventoryReport.getPurchaseRegister(outletId, query.from, query.to, actor);
  }

  // ─── Menu Performance ───────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/menu/top-items')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get top selling menu items' })
  getMenuTopItems(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: TopItemsReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuPerformance.getTopItems(outletId, query.from, query.to, query.limit, actor);
  }

  @Get('outlets/:outletId/reports/menu/slow-items')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get slow-moving menu items' })
  getMenuSlowItems(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuPerformance.getSlowItems(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/menu/food-cost')
  @Permissions('reports.sales')
  @ApiOperation({ summary: 'Get theoretical food cost percentage based on recipes' })
  getMenuFoodCost(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.menuPerformance.getFoodCost(outletId, query.from, query.to, actor);
  }

  // ─── Customer Reports ───────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/customers/new-vs-repeat')
  @Permissions('reports.customers')
  @ApiOperation({ summary: 'Get new vs repeat customer order breakdown' })
  getCustomerNewVsRepeat(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customerReport.getNewVsRepeat(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/customers/loyalty-liability')
  @Permissions('reports.customers')
  @ApiOperation({ summary: 'Get outstanding loyalty points liability' })
  getLoyaltyLiability(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customerReport.getLoyaltyLiability(outletId, actor);
  }

  @Get('outlets/:outletId/reports/customers/feedback-summary')
  @Permissions('reports.customers')
  @ApiOperation({ summary: 'Get customer feedback ratings and ticket resolution summary' })
  getFeedbackSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customerReport.getFeedbackSummary(outletId, query.from, query.to, actor);
  }

  // ─── Staff & Audit Reports ──────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/staff/shift-summary')
  @Permissions('reports.staff_audit')
  @ApiOperation({ summary: 'Get cashier shift summary report' })
  getShiftSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.staffAuditReport.getShiftSummary(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/staff/discount-log')
  @Permissions('reports.staff_audit')
  @ApiOperation({ summary: 'Get applied order discounts and approval log' })
  getDiscountLog(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.staffAuditReport.getDiscountLog(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/staff/void-log')
  @Permissions('reports.staff_audit')
  @ApiOperation({ summary: 'Get voided orders log' })
  getVoidLog(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.staffAuditReport.getVoidLog(outletId, query.from, query.to, actor);
  }

  @Get('outlets/:outletId/reports/staff/audit-log')
  @Permissions('reports.staff_audit')
  @ApiOperation({ summary: 'Get filtered outlet audit trail' })
  getAuditLog(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: AuditLogReportQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.staffAuditReport.getAuditLog(
      outletId,
      query.from,
      query.to,
      query.userId,
      query.action,
      actor,
    );
  }

  // ─── Finance Report ─────────────────────────────────────────────────────────

  @Get('outlets/:outletId/reports/finance/summary')
  @Permissions('reports.finance')
  @ApiOperation({ summary: 'Get finance tax & net revenue summary' })
  getFinanceSummary(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: DateRangeQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.financeReport.getSummary(outletId, query.from, query.to, actor);
  }

  // ─── Async Report Exports ───────────────────────────────────────────────────

  @Post('outlets/:outletId/reports/export')
  @Permissions('reports.export')
  @ApiOperation({ summary: 'Request an asynchronous CSV or JSON report export' })
  requestExport(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: RequestReportExportDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportExport.requestExport(outletId, dto, actor);
  }

  @Get('outlets/:outletId/reports/exports')
  @Permissions('reports.export')
  @ApiOperation({ summary: 'List report export jobs for an outlet' })
  listExports(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reportExport.listExports(outletId, actor);
  }

  @Get('reports/exports/:id')
  @Permissions('reports.export')
  @ApiOperation({ summary: 'Get export job status and generated content' })
  getExport(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.reportExport.getExport(id, actor);
  }
}
