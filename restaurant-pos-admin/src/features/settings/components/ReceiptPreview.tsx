import { QRCodeSVG } from 'qrcode.react';
import type { UpsertReceiptTemplatePayload } from '../types/settings.types.js';

export function ReceiptPreview({ template }: { template: UpsertReceiptTemplatePayload }) {
  const widthMm = template.thermoPrinterWidth ?? 80;
  const maxWidthClass = widthMm <= 58 ? 'max-w-[260px]' : 'max-w-[340px]';

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-[var(--ink-muted)]">
        <span className="font-semibold text-[var(--ink-secondary)]">Thermal Live Preview</span>
        <span className="font-mono">{widthMm}mm paper</span>
      </div>

      <div
        className={`mx-auto ${maxWidthClass} rounded-lg border border-dashed border-slate-300 bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm`}
      >
        <div className="text-center">
          {template.logoUrl ? (
            <img
              src={template.logoUrl}
              alt="Outlet logo preview"
              className="mx-auto mb-2 max-h-12 max-w-[140px] object-contain"
            />
          ) : null}
          <p className="text-sm font-bold uppercase tracking-wide">
            {template.headerLine1 || 'SPICE GARDEN RESTAURANT'}
          </p>
          {template.headerLine2 ? <p>{template.headerLine2}</p> : null}
          {template.headerLine3 ? <p>{template.headerLine3}</p> : null}
          {template.showGstin ? <p className="mt-1 font-semibold">GSTIN: 24AABCS1429B1Z5</p> : null}
        </div>

        <div className="my-2 border-t border-dashed border-slate-400" />

        <div className="space-y-0.5">
          {template.showOrderNumber !== false ? (
            <div className="flex justify-between">
              <span>Order #ORD-1042</span>
              <span>Table: T4</span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span>Invoice: INV-2026-089</span>
            <span>Dine-In</span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-slate-400" />

        <div className="space-y-1">
          <div className="flex justify-between font-semibold">
            <span>Item</span>
            <span>Amt</span>
          </div>
          <div className="flex justify-between">
            <span>2x Paneer Tikka</span>
            <span>560.00</span>
          </div>
          <div className="flex justify-between">
            <span>3x Butter Naan</span>
            <span>180.00</span>
          </div>
        </div>

        <div className="my-2 border-t border-dashed border-slate-400" />

        <div className="space-y-0.5">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>740.00</span>
          </div>
          <div className="flex justify-between">
            <span>CGST + SGST (5%)</span>
            <span>37.00</span>
          </div>
          <div className="flex justify-between text-xs font-bold">
            <span>GRAND TOTAL</span>
            <span>INR 777.00</span>
          </div>
        </div>

        {template.showLoyaltyBalance ? (
          <>
            <div className="my-2 border-t border-dashed border-slate-400" />
            <p className="text-center font-semibold">Loyalty Balance: 420 pts (+15 earned)</p>
          </>
        ) : null}

        {template.showFeedbackQr ? (
          <div className="mt-3 flex flex-col items-center gap-1">
            <QRCodeSVG value="https://pos.petpooja.local/feedback/sample" size={64} />
            <span className="text-[10px]">Scan to rate your dining experience</span>
          </div>
        ) : null}

        <div className="my-2 border-t border-dashed border-slate-400" />

        <div className="text-center text-[10px]">
          <p>{template.footerLine1 || 'Thank you for dining with us!'}</p>
          {template.footerLine2 ? <p>{template.footerLine2}</p> : null}
        </div>
      </div>
    </div>
  );
}
