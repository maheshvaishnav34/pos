import type {
  InvoiceItemLineSnapshot,
  InvoiceTaxLineSnapshot,
} from '../../payments/interfaces/invoice.interface.js';

export interface ReceiptTemplateInput {
  id?: string;
  templateName?: string;
  headerLine1?: string | null;
  headerLine2?: string | null;
  headerLine3?: string | null;
  footerLine1?: string | null;
  footerLine2?: string | null;
  showGstin?: boolean;
  showLoyaltyBalance?: boolean;
  showFeedbackQr?: boolean;
  showOrderNumber?: boolean;
  logoUrl?: string | null;
  thermoPrinterWidth?: number;
}

export interface ReceiptInvoiceInput {
  id: string;
  outletId: string;
  orderId: string;
  orderNumber: string | null;
  invoiceNumber: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  serviceCharge: string;
  roundingAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  guestName: string | null;
  guestPhone: string | null;
  guestGstin: string | null;
  issuedAt: Date;
  printCount: number;
  taxLines: InvoiceTaxLineSnapshot[];
  itemLines: InvoiceItemLineSnapshot[];
  outlet?: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    gstin: string | null;
  } | null;
}

export interface RenderedReceiptPayload {
  invoiceId: string;
  invoiceNumber: string;
  orderNumber: string | null;
  templateId: string | null;
  templateName: string;
  thermoPrinterWidth: number;
  header: {
    outletName: string | null;
    lines: string[];
    logoUrl: string | null;
    address: string | null;
    phone: string | null;
    gstin: string | null;
  };
  guest: {
    name: string | null;
    phone: string | null;
    gstin: string | null;
  };
  items: InvoiceItemLineSnapshot[];
  taxes: InvoiceTaxLineSnapshot[];
  totals: {
    subtotal: string;
    discountAmount: string;
    taxAmount: string;
    serviceCharge: string;
    roundingAmount: string;
    totalAmount: string;
    paidAmount: string;
    balanceDue: string;
  };
  footer: {
    lines: string[];
    feedbackQrUrl: string | null;
    loyaltyBalance: string | null;
  };
  flags: {
    showGstin: boolean;
    showLoyaltyBalance: boolean;
    showFeedbackQr: boolean;
    showOrderNumber: boolean;
  };
  issuedAt: Date;
  printCount: number;
}

export function renderReceiptPayload(
  invoice: ReceiptInvoiceInput,
  template?: ReceiptTemplateInput | null,
  options?: { loyaltyBalance?: string | null; feedbackBaseUrl?: string },
): RenderedReceiptPayload {
  const showGstin = template?.showGstin ?? true;
  const showOrderNumber = template?.showOrderNumber ?? true;
  const showLoyaltyBalance = template?.showLoyaltyBalance ?? false;
  const showFeedbackQr = template?.showFeedbackQr ?? false;
  const thermoPrinterWidth = template?.thermoPrinterWidth ?? 80;

  const headerLines = [
    template?.headerLine1 ?? invoice.outlet?.name ?? null,
    template?.headerLine2 ?? invoice.outlet?.address ?? null,
    template?.headerLine3 ?? null,
  ].filter((line): line is string => Boolean(line && line.trim().length > 0));

  const footerLines = [
    template?.footerLine1 ?? 'Thank you for dining with us!',
    template?.footerLine2 ?? null,
  ].filter((line): line is string => Boolean(line && line.trim().length > 0));

  const feedbackBase = options?.feedbackBaseUrl ?? 'https://feedback.pos.local/o';

  return {
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    orderNumber: showOrderNumber ? invoice.orderNumber : null,
    templateId: template?.id ?? null,
    templateName: template?.templateName ?? 'Default Receipt',
    thermoPrinterWidth,
    header: {
      outletName: invoice.outlet?.name ?? null,
      lines: headerLines,
      logoUrl: template?.logoUrl ?? null,
      address: invoice.outlet?.address ?? null,
      phone: invoice.outlet?.phone ?? null,
      gstin: showGstin ? (invoice.outlet?.gstin ?? null) : null,
    },
    guest: {
      name: invoice.guestName,
      phone: invoice.guestPhone,
      gstin: showGstin ? invoice.guestGstin : null,
    },
    items: invoice.itemLines,
    taxes: invoice.taxLines,
    totals: {
      subtotal: invoice.subtotal,
      discountAmount: invoice.discountAmount,
      taxAmount: invoice.taxAmount,
      serviceCharge: invoice.serviceCharge,
      roundingAmount: invoice.roundingAmount,
      totalAmount: invoice.totalAmount,
      paidAmount: invoice.paidAmount,
      balanceDue: invoice.balanceDue,
    },
    footer: {
      lines: footerLines,
      feedbackQrUrl: showFeedbackQr
        ? `${feedbackBase}/${invoice.outletId}?order=${invoice.orderId}`
        : null,
      loyaltyBalance: showLoyaltyBalance ? (options?.loyaltyBalance ?? '0.00') : null,
    },
    flags: {
      showGstin,
      showLoyaltyBalance,
      showFeedbackQr,
      showOrderNumber,
    },
    issuedAt: invoice.issuedAt,
    printCount: invoice.printCount,
  };
}
