import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { useState } from 'react';
import type {
  IngredientUnit,
  PurchaseOrderRecord,
  QualityStatus,
} from '../types/inventory.types.js';

export interface GrnItemDraft {
  purchaseOrderItemId: string;
  ingredientId: string;
  ingredientName: string;
  orderedQty: string;
  receivedQty: string;
  unit: IngredientUnit;
  unitCost: string;
  batchNumber: string;
  qualityStatus: QualityStatus;
}

export function GrnReceivingForm({
  po,
  isPending,
  onSubmit,
  onCancel,
}: {
  po: PurchaseOrderRecord;
  isPending: boolean;
  onSubmit: (payload: {
    purchaseOrderId: string;
    notes?: string;
    items: Array<{
      purchaseOrderItemId: string;
      ingredientId: string;
      receivedQty: number;
      unit: NonNullable<PurchaseOrderRecord['items']>[number]['unit'];
      unitCost: number;
      batchNumber?: string;
      qualityStatus: QualityStatus;
    }>;
  }) => void;
  onCancel: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [drafts, setDrafts] = useState<GrnItemDraft[]>(() =>
    (po.items ?? []).map((item) => ({
      purchaseOrderItemId: item.id,
      ingredientId: item.ingredientId,
      ingredientName: item.ingredient?.name ?? item.ingredientId.slice(0, 8),
      orderedQty: item.orderedQty,
      receivedQty: item.orderedQty,
      unit: item.unit,
      unitCost: item.unitCost,
      batchNumber: '',
      qualityStatus: 'ACCEPTED',
    })),
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          purchaseOrderId: po.id,
          notes: notes.trim() || undefined,
          items: drafts.map((d) => ({
            purchaseOrderItemId: d.purchaseOrderItemId,
            ingredientId: d.ingredientId,
            receivedQty: Number.parseFloat(d.receivedQty) || 0,
            unit: d.unit,
            unitCost: Number.parseFloat(d.unitCost) || 0,
            batchNumber: d.batchNumber.trim() || undefined,
            qualityStatus: d.qualityStatus,
          })),
        });
      }}
      className="space-y-4"
    >
      <div className="space-y-3">
        {drafts.map((row, idx) => (
          <div
            key={row.purchaseOrderItemId}
            className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3"
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>{row.ingredientName}</span>
              <span className="text-[var(--ink-muted)]">
                Ordered: {row.orderedQty} {row.unit}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium">Received Qty</label>
                <Input
                  type="number"
                  step="0.0001"
                  value={row.receivedQty}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, receivedQty: e.target.value } : d)),
                    )
                  }
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium">Unit Cost</label>
                <Input
                  type="number"
                  step="0.01"
                  value={row.unitCost}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, unitCost: e.target.value } : d)),
                    )
                  }
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium">Batch #</label>
                <Input
                  value={row.batchNumber}
                  onChange={(e) =>
                    setDrafts((prev) =>
                      prev.map((d, i) => (i === idx ? { ...d, batchNumber: e.target.value } : d)),
                    )
                  }
                  placeholder="BATCH-01"
                  className="mt-1"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div>
        <label htmlFor="grn-notes" className="block text-sm font-medium">
          Receiving Notes
        </label>
        <Input
          id="grn-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Quality check & invoice ref"
          className="mt-1"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Creating GRN...' : 'Create GRN Draft'}
        </Button>
      </div>
    </form>
  );
}
