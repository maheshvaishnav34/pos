import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ResponseMessage } from '../../common/decorators/api-response-message.decorator.js';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../common/decorators/permissions.decorator.js';
import { RequireBusinessScope, RequireOutletScope } from '../../common/decorators/tenant-scope.decorator.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ExpenseStatus } from '../../generated/prisma/client.js';
import { ExpensesService } from './expenses.service.js';

@ApiTags('Expenses & Petty Cash')
@ApiBearerAuth('access-token')
@Controller()
export class ExpensesController {
  constructor(private readonly expensesService: ExpensesService) {}

  @Get('businesses/:businessId/expense-categories')
  @Permissions('expenses.view')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Expense categories retrieved')
  listCategories(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.listCategories(businessId, actor);
  }

  @Post('businesses/:businessId/expense-categories')
  @Permissions('expenses.manage')
  @RequireBusinessScope('params', 'businessId')
  @ResponseMessage('Expense category created')
  createCategory(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: { name: string; code: string },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.createCategory(businessId, dto, actor);
  }

  @Get('outlets/:outletId/expenses')
  @Permissions('expenses.view')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Outlet expenses retrieved')
  listExpenses(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Query() query: { status?: ExpenseStatus; from?: string; to?: string; page?: number; limit?: number },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.listExpenses(outletId, query, actor);
  }

  @Post('outlets/:outletId/expenses')
  @Permissions('expenses.manage')
  @RequireOutletScope('params', 'outletId')
  @ResponseMessage('Expense recorded')
  createExpense(
    @Param('outletId', ParseUUIDPipe) outletId: string,
    @Body()
    dto: {
      categoryId: string;
      amount: string;
      paymentMethod?: string;
      vendorName?: string;
      invoiceRef?: string;
      notes?: string;
      incurredAt?: string;
    },
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.createExpense(outletId, dto, actor);
  }

  @Patch('expenses/:id/approve')
  @Permissions('expenses.approve')
  @ResponseMessage('Expense approved')
  @ApiOperation({ summary: 'Approve an outlet expense' })
  approveExpense(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.decideExpense(id, ExpenseStatus.APPROVED, actor);
  }

  @Patch('expenses/:id/reject')
  @Permissions('expenses.approve')
  @ResponseMessage('Expense rejected')
  @ApiOperation({ summary: 'Reject an outlet expense' })
  rejectExpense(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.expensesService.decideExpense(id, ExpenseStatus.REJECTED, actor);
  }
}
