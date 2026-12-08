import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { QRCodeSVG } from 'qrcode.react';
import type { InvoiceRecord } from '../types/payments.types.js';

export function exportInvoicePdf(invoice: InvoiceRecord): void {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text(invoice.outlet?.name ?? 'Restaurant POS Tax Invoice', 14, 18);
  doc.setFontSize(10);
  if (invoice.outlet?.address) doc.text(invoice.outlet.address, 14, 24);
  if (invoice.outlet?.gstin) doc.text(`GSTIN: ${invoice.outlet.gstin}`, 14, 30);

  doc.text(`Invoice: ${invoice.invoiceNumber}`, 14, 38);
  doc.text(`Order: ${invoice.orderNumber ?? invoice.orderId}`, 14, 43);
  doc.text(`Issued: ${new Date(invoice.issuedAt).toLocaleString()}`, 14, 48);

  autoTable(doc, {
    startY: 54,
    head: [['Item', 'Qty', 'Rate', 'Total']],
    body: invoice.itemLines.map((line) => [
      line.variantName ? `${line.name} (${line.variantName})` : line.name,
      String(line.quantity),
      formatCurrency(line.unitPrice),
      formatCurrency(line.lineTotal),
    ]),
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.text(`Subtotal: ${formatCurrency(invoice.subtotal)}`, 14, finalY + 10);
  doc.text(`Discount: -${formatCurrency(invoice.discountAmount)}`, 14, finalY + 16);
  doc.text(`Tax: ${formatCurrency(invoice.taxAmount)}`, 14, finalY + 22);
  doc.setFontSize(12);
  doc.text(`Total: ${formatCurrency(invoice.totalAmount)}`, 14, finalY + 30);

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

export function InvoicePrintView({ invoice }: { invoice: InvoiceRecord }) {
  const qrPayload = JSON.stringify({
    invoiceNumber: invoice.invoiceNumber,
    total: invoice.totalAmount,
    issuedAt: invoice.issuedAt,
  });

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[var(--border-subtle)] bg-white p-6 text-slate-900 shadow-sm">
      <div className="border-b border-dashed border-slate-300 pb-4 text-center">
        <h2 className="text-lg font-bold text-slate-900">
          {invoice.outlet?.name ?? 'Restaurant Tax Invoice'}
        </h2>
        {invoice.outlet?.address ? (
          <p className="mt-1 text-xs text-slate-600">{invoice.outlet.address}</p>
        ) : null}
        {invoice.outlet?.gstin ? (
          <p className="text-xs font-medium text-slate-700">GSTIN: {invoice.outlet.gstin}</p>
        ) : null}
        <div className="mt-2 flex items-center justify-center gap-2">
          <span className="font-mono text-sm font-bold">{invoice.invoiceNumber}</span>
          <StatusBadge status={invoice.status} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 border-b border-dashed border-slate-300 py-3 text-xs text-slate-700">
        <span>Order: {invoice.orderNumber ?? invoice.orderId.slice(0, 8)}</span>
        <span className="text-right">Prints: {invoice.printCount}</span>
        <span>Issued: {formatInTimezone(invoice.issuedAt)}</span>
        {invoice.guestName ? <span className="text-right">{invoice.guestName}</span> : null}
      </div>

      <table className="my-3 w-full text-xs">
        <thead className="border-b border-slate-300 text-slate-600">
          <tr>
            <th className="py-1.5 text-left">Item</th>
            <th className="py-1.5 text-center">Qty</th>
            <th className="py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {invoice.itemLines.map((line, i) => (
            <tr key={`${line.name}-${i}`}>
              <td className="py-1.5">
                {line.name}
                {line.variantName ? (
                  <span className="block text-[11px] text-slate-500">{line.variantName}</span>
                ) : null}
              </td>
              <td className="py-1.5 text-center tabular-nums">{line.quantity}</td>
              <td className="py-1.5 text-right tabular-nums">{formatCurrency(line.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-1 border-t border-dashed border-slate-300 pt-3 text-xs">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatCurrency(invoice.subtotal)}</span>
        </div>
        {invoice.discountAmount !== '0.00' ? (
          <div className="flex justify-between text-emerald-700">
            <span>Discount</span>
            <span className="tabular-nums">-{formatCurrency(invoice.discountAmount)}</span>
          </div>
        ) : null}
        {invoice.taxLines.map((tax, idx) => (
          <div key={`${tax.taxLabel}-${idx}`} className="flex justify-between text-slate-600">
            <span>
              {tax.taxLabel} ({tax.taxRate}%)
            </span>
            <span className="tabular-nums">{formatCurrency(tax.taxAmount)}</span>
          </div>
        ))}
        {invoice.serviceCharge !== '0.00' ? (
          <div className="flex justify-between text-slate-600">
            <span>Service Charge</span>
            <span className="tabular-nums">{formatCurrency(invoice.serviceCharge)}</span>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
          <span>Grand Total</span>
          <span className="tabular-nums">{formatCurrency(invoice.totalAmount)}</span>
        </div>
        <div className="flex justify-between text-slate-600">
          <span>Paid</span>
          <span className="tabular-nums">{formatCurrency(invoice.paidAmount)}</span>
        </div>
      </div>

      <div className="mt-5 flex flex-col items-center gap-2 border-t border-dashed border-slate-300 pt-4">
        <QRCodeSVG value={qrPayload} size={96} />
        <p className="text-[11px] text-slate-500">Scan for digital tax invoice verification</p>
      </div>
    </div>
  );
}
