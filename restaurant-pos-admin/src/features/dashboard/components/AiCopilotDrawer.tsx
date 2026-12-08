import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { ingredientsApi } from '@/features/inventory/api/ingredients.api.js';
import { dayEndApi } from '@/features/reports/api/day-end.api.js';
import { reportsApi } from '@/features/reports/api/reports.api.js';
import { formatCurrency } from '@/lib/decimal.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { Bot, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { dashboardApi } from '../api/dashboard.api.js';

interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTIONS = [
  'Why was cash variance negative today?',
  'Which 5 dishes had the highest sales this week?',
  'Which low-stock ingredients need purchase orders?',
];

export function AiCopilotDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const [prompt, setPrompt] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask me about today’s cash variance, top-selling dishes, or low-stock reorder drafts.',
    },
  ]);

  const askCopilot = async (question: string) => {
    const clean = question.trim();
    if (!clean || isThinking) return;
    setPrompt('');
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    setIsThinking(true);

    try {
      const lower = clean.toLowerCase();
      let answer = '';

      if (lower.includes('variance') || lower.includes('cash')) {
        if (!outletId) {
          answer =
            'Select an outlet in the top bar first to inspect drawer variance and Day-End records.';
        } else {
          const dayEnd = await dayEndApi.getCurrent(outletId);
          answer = dayEnd.cashVariance
            ? `Business Date ${dayEnd.businessDate} (${dayEnd.status}) currently records a cash variance of ${formatCurrency(dayEnd.cashVariance)}. Review Shift Close notes or refund logs under Cashier -> Shifts.`
            : `Business Date ${dayEnd.businessDate} (${dayEnd.status}) has no recorded cash variance yet. Use the Cash Denomination Counter during Shift or Day-End Close to verify drawer totals.`;
        }
      } else if (lower.includes('stock') || lower.includes('ingredient') || lower.includes('po')) {
        if (!outletId) {
          answer = 'Select an outlet first so I can scan live stock alert thresholds.';
        } else {
          const allAlerts = await ingredientsApi.listStockAlerts(outletId);
          const alerts = allAlerts.filter((a) => !a.isAcknowledged);
          if (alerts.length === 0) {
            answer =
              'All monitored ingredients are currently above reorder thresholds. Zero urgent POs required.';
          } else {
            const top = alerts
              .slice(0, 5)
              .map(
                (a) =>
                  `• ${a.ingredient?.name ?? a.ingredientId}: ${a.currentQty} (threshold ${a.thresholdQty})`,
              )
              .join('\n');
            answer = `Found ${alerts.length} unacknowledged stock alert(s):\n${top}\nRecommended action: Generate a draft Purchase Order from Inventory -> Purchase Orders.`;
          }
        }
      } else {
        const today = new Date().toISOString().slice(0, 10);
        const weekAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        const [topProducts, sales] = await Promise.all([
          dashboardApi.getTopProducts({ period: 'LAST_7_DAYS', limit: 5 }),
          outletId ? reportsApi.getSalesSummary(outletId, weekAgo, today) : Promise.resolve(null),
        ]);

        const itemsList = (topProducts.products ?? [])
          .slice(0, 5)
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.productName} — ${p.quantitySold} sold (${formatCurrency(p.salesAmount)})`,
          )
          .join('\n');

        answer = [
          itemsList
            ? `Top dishes over the last 7 days:\n${itemsList}`
            : 'No dish sales recorded yet for this period.',
          sales
            ? `7-Day Outlet Net Sales: ${formatCurrency(sales.netSales)} across ${sales.totalOrders} orders.`
            : '',
        ]
          .filter(Boolean)
          .join('\n\n');
      }

      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', text: answer }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: 'Unable to fetch analytics metrics right now. Please verify your active tenant scope and permissions.',
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="AI Operations Copilot"
      description="Query live POS revenue, cash variance & inventory reorder insights."
      size="lg"
    >
      <div className="flex h-[72vh] flex-col justify-between gap-4">
        <div className="space-y-3 overflow-y-auto pr-1">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void askCopilot(s)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[var(--brand-primary)]"
              >
                <Sparkles className="size-3 text-[var(--brand-primary)]" aria-hidden="true" />
                {s}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-2xl p-3 text-xs whitespace-pre-line ${
                  m.role === 'user'
                    ? 'ml-8 bg-[var(--brand-primary)] text-white'
                    : 'mr-4 border border-[var(--border-subtle)] bg-[var(--surface-muted)] text-[var(--ink-primary)]'
                }`}
              >
                {m.role === 'assistant' ? (
                  <p className="mb-1 flex items-center gap-1 font-bold text-[var(--brand-primary)]">
                    <Bot className="size-3.5" aria-hidden="true" />
                    Copilot Insight
                  </p>
                ) : null}
                {m.text}
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askCopilot(prompt);
          }}
          className="flex gap-2 border-t border-[var(--border-subtle)] pt-3"
        >
          <Input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask about sales, food cost, variance or low stock..."
            disabled={isThinking}
          />
          <Button type="submit" disabled={isThinking || !prompt.trim()}>
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </form>
      </div>
    </SideDrawer>
  );
}
