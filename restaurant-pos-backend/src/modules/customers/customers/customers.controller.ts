import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Permissions } from '../../../common/decorators/permissions.decorator.js';
import type { AuthenticatedUser } from '../../../common/interfaces/authenticated-user.interface.js';
import type { RequestWithId } from '../../../common/interfaces/request-with-id.interface.js';
import { extractRequestMetadata } from '../../../common/utils/request-meta.util.js';
import type {
  CreateCustomerDto,
  ListCustomersQueryDto,
  UpdateCustomerConsentsDto,
  UpdateCustomerDto,
} from '../dto/customer.dto.js';
import { CustomersService } from './customers.service.js';

@ApiTags('CRM - Customers')
@ApiBearerAuth('access-token')
@Controller()
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Post('businesses/:businessId/customers')
  @Permissions('customers.manage')
  @ApiOperation({ summary: 'Register a customer in a business (deduplicated by phone)' })
  create(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateCustomerDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.customersService.create(businessId, dto, actor, extractRequestMetadata(req));
  }

  @Get('businesses/:businessId/customers')
  @Permissions('customers.view')
  @ApiOperation({ summary: 'List customers in a business with search and tier filters' })
  findAll(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListCustomersQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customersService.findAll(businessId, query, actor);
  }

  @Get('businesses/:businessId/customers/export')
  @Permissions('customers.export')
  @ApiOperation({ summary: 'Export GDPR-compliant customer list excluding active suppression' })
  exportCustomers(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.customersService.exportCustomers(businessId, actor, extractRequestMetadata(req));
  }

  @Get('businesses/:businessId/customers/:id')
  @Permissions('customers.view')
  @ApiOperation({ summary: 'Get customer profile with channel consent flags' })
  findOne(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customersService.findOne(businessId, id, actor);
  }

  @Patch('businesses/:businessId/customers/:id')
  @Permissions('customers.manage')
  @ApiOperation({ summary: 'Update customer profile details' })
  update(
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.customersService.update(businessId, id, dto, actor, extractRequestMetadata(req));
  }

  @Patch('customers/:id/consents')
  @Permissions('customers.manage')
  @ApiOperation({ summary: 'Grant or revoke customer communication/marketing consents' })
  updateConsents(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerConsentsDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithId,
  ) {
    return this.customersService.updateConsents(id, dto, actor, extractRequestMetadata(req));
  }

  @Get('customers/:id/orders')
  @Permissions('customers.view')
  @ApiOperation({ summary: 'Get customer visit summary and linked order history' })
  getCustomerOrders(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.customersService.getCustomerOrders(id, actor);
  }
}
