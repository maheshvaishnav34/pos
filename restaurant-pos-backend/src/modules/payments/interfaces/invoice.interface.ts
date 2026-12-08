import type { InvoiceStatus } from '../../../generated/prisma/enums.js';
import type { InvoiceResponseDto } from '../dto/payment-response.dto.js';

export interface InvoiceModifierSnapshot {
  name: string;
  quantity: number;
  additionalPrice: string;
}

export interface InvoiceItemLineSnapshot {
  orderItemId: string;
  menuItemId: string;
  name: string;
  variantName: string | null;
  sku: string | null;
  quantity: number;
  unitPrice: string;
  taxRate: string;
  discountAmount: string;
  lineTotal: string;
  modifiers: InvoiceModifierSnapshot[];
}

export interface InvoiceTaxLineSnapshot {
  taxLabel: string;
  taxRate: string;
  taxableAmount: string;
  taxAmount: string;
}

export interface PaginatedInvoicesResult {
  items: InvoiceResponseDto[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface InvoiceCancellationResult {
  id: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  creditNoteReference: string | null;
  cancelledAt: Date;
  cancelReason: string;
}
