import { formatCurrency, parseDecimal, subtractDecimal } from '@/lib/decimal.js';
import type { RecipeCostResponse } from '../types/inventory.types.js';

export function RecipeCostCard({
  menuItemName,
  sellingPrice,
  costData,
}: {
  menuItemName: string;
  sellingPrice: string;
  costData: RecipeCostResponse | null;
}) {
  if (!costData) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-sm text-[var(--ink-muted)]">
        Select a menu item to inspect or configure its ingredient BOM and theoretical food cost.
      </div>
    );
  }

  const margin = subtractDecimal(parseDecimal(sellingPrice), parseDecimal(costData.totalCost));

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h3 className="text-base font-bold text-[var(--ink-primary)]">
            {menuItemName} — Costing
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            {costData.lines.length} linked ingredient line{costData.lines.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex gap-4 text-right text-xs">
          <div>
            <p className="text-[var(--ink-muted)]">Recipe Cost</p>
            <p className="text-base font-bold tabular-nums text-[var(--brand-primary)]">
              {formatCurrency(costData.totalCost)}
            </p>
          </div>
          <div>
            <p className="text-[var(--ink-muted)]">Est. Margin</p>
            <p className="text-base font-bold tabular-nums text-[var(--status-success)]">
              {formatCurrency(margin)}
            </p>
          </div>
        </div>
      </div>

      {costData.lines.length > 0 ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Recipe ingredient breakdown"
          className="pos-table-region mt-3"
        >
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Recipe ingredient breakdown and unit cost</caption>
            <thead className="border-b border-[var(--border-subtle)] text-[var(--ink-muted)]">
              <tr>
                <th scope="col" className="py-2">
                  Ingredient
                </th>
                <th scope="col" className="py-2 text-right">
                  Qty
                </th>
                <th scope="col" className="py-2 text-right">
                  Effective Qty
                </th>
                <th scope="col" className="py-2 text-right">
                  Line Cost
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {costData.lines.map((line) => (
                <tr key={line.ingredientId}>
                  <td className="py-2 font-medium text-[var(--ink-primary)]">{line.name}</td>
                  <td className="py-2 text-right tabular-nums">
                    {line.quantity} {line.unit}
                  </td>
                  <td className="py-2 text-right tabular-nums text-[var(--ink-muted)]">
                    {line.effectiveQty}
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums">
                    {formatCurrency(line.lineCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-xs text-[var(--ink-muted)]">
          No recipe ingredients configured yet.
        </p>
      )}
    </div>
  );
}
