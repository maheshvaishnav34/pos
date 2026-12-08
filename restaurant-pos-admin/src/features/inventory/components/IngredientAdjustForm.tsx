import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { useState } from 'react';
import type { StockMovementType } from '../types/inventory.types.js';

const MANUAL_MOVEMENTS: Array<{ value: StockMovementType; label: string }> = [
  { value: 'MANUAL_ADJUSTMENT', label: 'Manual Stock Adjustment' },
  { value: 'OPENING', label: 'Opening Stock Entry' },
  { value: 'WASTAGE', label: 'Wastage / Spoilage' },
  { value: 'RETURN_TO_SUPPLIER', label: 'Return to Supplier' },
  { value: 'STAFF_MEAL', label: 'Staff Meal Consumption' },
  { value: 'COMPLIMENTARY', label: 'Complimentary Usage' },
];

export function IngredientAdjustForm({
  ingredientName,
  isPending,
  onSubmit,
  onCancel,
}: {
  ingredientName: string;
  isPending: boolean;
  onSubmit: (payload: {
    movementType: StockMovementType;
    qty: number;
    unitCost?: number;
    batchNumber?: string;
    notes?: string;
  }) => void;
  onCancel: () => void;
}) {
  const [movementType, setMovementType] = useState<StockMovementType>('MANUAL_ADJUSTMENT');
  const [qty, setQty] = useState('1');
  const [unitCost, setUnitCost] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [notes, setNotes] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const parsedQty = Number.parseFloat(qty);
        if (!Number.isFinite(parsedQty) || parsedQty <= 0) return;
        const parsedCost = unitCost.trim() ? Number.parseFloat(unitCost) : undefined;
        onSubmit({
          movementType,
          qty: parsedQty,
          unitCost: parsedCost && Number.isFinite(parsedCost) ? parsedCost : undefined,
          batchNumber: batchNumber.trim() || undefined,
          notes: notes.trim() || undefined,
        });
      }}
      className="space-y-4"
    >
      <p className="rounded-lg bg-[var(--surface-muted)] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)]">
        Ingredient: <strong className="text-[var(--ink-primary)]">{ingredientName}</strong>
      </p>

      <div>
        <label className="block text-sm font-medium">Movement Type *</label>
        <Select value={movementType} onValueChange={(v) => setMovementType(v as StockMovementType)}>
          <SelectTrigger className="mt-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MANUAL_MOVEMENTS.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="adj-qty" className="block text-sm font-medium">
            Quantity *
          </label>
          <Input
            id="adj-qty"
            type="number"
            step="0.0001"
            min="0.0001"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
            className="mt-1 tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="adj-cost" className="block text-sm font-medium">
            Unit Cost (optional)
          </label>
          <Input
            id="adj-cost"
            type="number"
            step="0.01"
            min="0"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
      </div>

      <div>
        <label htmlFor="adj-batch" className="block text-sm font-medium">
          Batch Number
        </label>
        <Input
          id="adj-batch"
          value={batchNumber}
          onChange={(e) => setBatchNumber(e.target.value)}
          className="mt-1"
        />
      </div>

      <div>
        <label htmlFor="adj-notes" className="block text-sm font-medium">
          Notes / Reason
        </label>
        <Input
          id="adj-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Monthly cycle count variance"
          className="mt-1"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Recording...' : 'Record Stock Movement'}
        </Button>
      </div>
    </form>
  );
}
