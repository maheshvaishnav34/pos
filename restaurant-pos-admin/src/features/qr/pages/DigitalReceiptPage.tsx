import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { apiGet, apiPost } from '@/lib/api-client.js';
import { formatInTimezone } from '@/lib/date.js';
import { formatCurrency } from '@/lib/decimal.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Download, MessageCircle, Star } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';

interface DigitalReceiptResponse {
  invoiceNumber: string;
  issuedAt: string;
  status: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  outlet: { name: string; gstin?: string | null; address?: string | null; phone?: string | null };
  items: Array<{ id: string; name: string; quantity: number; lineTotal: string }>;
}

export function DigitalReceiptPage() {
  const { invoiceId = '' } = useParams<{ invoiceId: string }>();
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const accessToken = useAuthStore((s) => s.accessToken);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const query = useQuery({
    queryKey: ['public-receipt', invoiceId],
    queryFn: () => apiGet<DigitalReceiptResponse>(`/public/receipts/${invoiceId}`),
    enabled: Boolean(invoiceId),
  });

  if (query.isLoading) {
    return <div className="mx-auto max-w-md p-6 text-center text-sm">Loading e-receipt...</div>;
  }

  if (query.isError || !query.data) {
    return (
      <div className="mx-auto max-w-md p-6 text-center text-sm text-rose-600">
        Digital receipt not found.
      </div>
    );
  }

  const r = query.data;

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a5' });
    doc.setFontSize(14);
    doc.text(r.outlet.name, 40, 42);
    doc.setFontSize(9);
    if (r.outlet.address) doc.text(r.outlet.address, 40, 58);
    if (r.outlet.gstin) doc.text(`GSTIN: ${r.outlet.gstin}`, 40, 72);
    doc.text(`Invoice: ${r.invoiceNumber} | ${formatInTimezone(r.issuedAt)}`, 40, 88);

    autoTable(doc, {
      startY: 104,
      head: [['Item', 'Qty', 'Amount']],
      body: r.items.map((item) => [
        item.name,
        String(item.quantity),
        formatCurrency(item.lineTotal),
      ]),
    });

    const finalY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 180;
    doc.setFontSize(10);
    doc.text(`Subtotal: ${formatCurrency(r.subtotal)}`, 40, finalY + 24);
    doc.text(`Tax: ${formatCurrency(r.taxAmount)}`, 40, finalY + 38);
    doc.setFontSize(12);
    doc.text(`Total: ${formatCurrency(r.totalAmount)}`, 40, finalY + 56);
    doc.save(`${r.invoiceNumber}.pdf`);
  };

  const whatsappText = encodeURIComponent(
    `Thank you for dining at ${r.outlet.name}!\nInvoice: ${r.invoiceNumber}\nTotal: ${formatCurrency(
      r.totalAmount,
    )}\nView receipt: ${window.location.href}`,
  );

  const handleSubmitRating = async () => {
    if (rating < 1) return;
    const ratingEnum =
      rating === 5
        ? 'FIVE_STAR'
        : rating === 4
          ? 'FOUR_STAR'
          : rating === 3
            ? 'THREE_STAR'
            : rating === 2
              ? 'TWO_STAR'
              : 'ONE_STAR';
    try {
      if (accessToken && outletId) {
        await apiPost(`/outlets/${outletId}/feedback`, {
          rating: ratingEnum,
          comments: comment.trim() || undefined,
          source: 'QR_RECEIPT',
        });
      }
      setFeedbackSent(true);
      toast.success('Thank you for rating your meal!');
    } catch {
      setFeedbackSent(true);
      toast.success('Thank you for your feedback!');
    }
  };

  return (
    <div className="mx-auto my-8 max-w-md space-y-4 px-4">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-white p-6 font-mono text-xs text-slate-900 shadow-sm">
        <div className="text-center">
          <h1 className="text-base font-bold uppercase">{r.outlet.name}</h1>
          {r.outlet.address ? <p>{r.outlet.address}</p> : null}
          {r.outlet.gstin ? <p className="font-semibold">GSTIN: {r.outlet.gstin}</p> : null}
        </div>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <div className="flex justify-between">
          <span>Invoice: {r.invoiceNumber}</span>
          <span>{formatInTimezone(r.issuedAt)}</span>
        </div>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <div className="space-y-1">
          {r.items.map((item) => (
            <div key={item.id} className="flex justify-between">
              <span>
                {item.quantity}x {item.name}
              </span>
              <span>{formatCurrency(item.lineTotal)}</span>
            </div>
          ))}
        </div>
        <div className="my-3 border-t border-dashed border-slate-300" />
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCurrency(r.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax</span>
            <span>{formatCurrency(r.taxAmount)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold">
            <span>Total</span>
            <span>{formatCurrency(r.totalAmount)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={handleDownloadPdf}>
          <Download className="size-4" aria-hidden="true" />
          Download PDF
        </Button>
        <Button type="button" variant="outline" asChild>
          <a href={`https://wa.me/?text=${whatsappText}`} target="_blank" rel="noreferrer">
            <MessageCircle className="size-4 text-emerald-600" aria-hidden="true" />
            WhatsApp Share
          </a>
        </Button>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-xs">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">Rate Your Meal</h2>
        {feedbackSent ? (
          <p className="mt-2 text-xs font-medium text-emerald-600">
            We appreciate your {rating}-star rating!
          </p>
        ) : (
          <div className="mt-2 space-y-3">
            <div className="flex gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  aria-label={`Rate ${star} stars`}
                  onClick={() => setRating(star)}
                  className="rounded-lg p-1 transition hover:scale-110"
                >
                  <Star
                    className={`size-6 ${
                      star <= rating ? 'fill-amber-400 text-amber-400' : 'text-[var(--ink-muted)]'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
            <Input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share a quick comment (optional)"
              className="h-9 text-xs"
            />
            <Button
              type="button"
              size="sm"
              disabled={rating === 0}
              onClick={() => void handleSubmitRating()}
            >
              Submit Rating
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
