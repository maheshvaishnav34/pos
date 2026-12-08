import { Controller, Get, Post, Patch, Param, Body, Query, ParseUUIDPipe } from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import { StockService } from './stock.service.js';
import type {
  AdjustStockDto,
  TransferStockDto,
  ListStockQueryDto,
  ListLedgerQueryDto,
} from '../dto/stock.dto.js';

@Controller('outlets/:outletId/stock')
export class StockController {
  constructor(private readonly stockService: StockService) {}

  @Get()
  @Permissions('inventory.view')
  listBalances(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListStockQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.listBalances(outletId, query, actor);
  }

  @Post('adjust')
  @Permissions('inventory.adjust')
  adjustStock(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: AdjustStockDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.adjustStock(outletId, dto, actor);
  }

  @Post('transfer')
  @Permissions('inventory.transfer')
  transferStock(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body() dto: TransferStockDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.transferStock(outletId, dto, actor);
  }

  @Get('ledger')
  @Permissions('inventory.view')
  listLedger(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: ListLedgerQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.listLedger(outletId, query, actor);
  }

  @Get('alerts')
  @Permissions('stock_alerts.view')
  listAlerts(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.listAlerts(outletId, actor);
  }
}

@Controller('stock/alerts')
export class StockAlertsController {
  constructor(private readonly stockService: StockService) {}

  @Patch(':alertId/acknowledge')
  @Permissions('stock_alerts.acknowledge')
  acknowledgeAlert(
    @Param('alertId', ParseUUIDPipe) alertId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.stockService.acknowledgeAlert(alertId, actor);
  }
}
