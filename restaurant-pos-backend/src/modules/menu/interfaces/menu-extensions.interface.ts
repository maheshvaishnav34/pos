export const TAX_CLASS_PROVIDER_PORT = Symbol('TAX_CLASS_PROVIDER_PORT');
export const INVENTORY_AVAILABILITY_PORT = Symbol('INVENTORY_AVAILABILITY_PORT');

export interface TaxClassResolution {
  taxClassCode: string | null;
  configured: boolean;
  note: string;
}

export interface TaxClassProviderPort {
  isAvailable(): boolean;
  resolveTaxMetadata(
    businessId: string,
    outletId: string | null,
    taxClassCode: string | null,
  ): Promise<TaxClassResolution>;
}

export interface InventoryStockCheckResult {
  available: boolean;
  stockStatus: 'IN_STOCK' | 'LOW_STOCK' | 'SOLD_OUT' | 'UNTRACKED';
  source: 'INVENTORY_MODULE' | 'NOT_IMPLEMENTED';
  note?: string;
}

export interface InventoryAvailabilityPort {
  isAvailable(): boolean;
  checkItemAvailability(
    businessId: string,
    outletId: string | null,
    menuItemId: string,
  ): Promise<InventoryStockCheckResult>;
}
