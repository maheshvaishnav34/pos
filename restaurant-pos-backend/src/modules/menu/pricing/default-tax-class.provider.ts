import { Injectable } from '@nestjs/common';
import type {
  TaxClassProviderPort,
  TaxClassResolution,
} from '../interfaces/menu-extensions.interface.js';

@Injectable()
export class DefaultTaxClassProvider implements TaxClassProviderPort {
  isAvailable(): boolean {
    return false;
  }

  resolveTaxMetadata(
    _businessId: string,
    _outletId: string | null,
    taxClassCode: string | null,
  ): Promise<TaxClassResolution> {
    return Promise.resolve({
      taxClassCode,
      configured: false,
      note: 'Tax calculation module is not yet implemented; taxClassCode preserved as extension hook',
    });
  }
}
