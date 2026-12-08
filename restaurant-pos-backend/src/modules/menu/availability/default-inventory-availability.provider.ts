import { Injectable } from '@nestjs/common';
import type {
  InventoryAvailabilityPort,
  InventoryStockCheckResult,
} from '../interfaces/menu-extensions.interface.js';

@Injectable()
export class DefaultInventoryAvailabilityProvider implements InventoryAvailabilityPort {
  isAvailable(): boolean {
    return false;
  }

  checkItemAvailability(
    _businessId: string,
    _outletId: string | null,
    _menuItemId: string,
  ): Promise<InventoryStockCheckResult> {
    return Promise.resolve({
      available: true,
      stockStatus: 'UNTRACKED',
      source: 'NOT_IMPLEMENTED',
      note: 'Inventory module not connected; falling back to manual and scheduled availability',
    });
  }
}
