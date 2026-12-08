import {
  addDecimal,
  Decimal,
  parseDecimal,
  subtractDecimal,
  toDecimalString,
} from '@/lib/decimal.js';
import { useCallback, useMemo, useState } from 'react';
import type { PaymentMethod } from '../types/payments.types.js';

export interface SplitPaymentRow {
  id: string;
  paymentMethod: PaymentMethod;
  amount: string;
  referenceNumber?: string;
}

let rowCounter = 1;

export function usePaymentFlow(orderBalanceDue: string) {
  const [rows, setRows] = useState<SplitPaymentRow[]>(() => [
    { id: `tender-${rowCounter++}`, paymentMethod: 'CASH', amount: orderBalanceDue },
  ]);

  const resetRows = useCallback((balanceDue: string) => {
    setRows([{ id: `tender-${rowCounter++}`, paymentMethod: 'CASH', amount: balanceDue }]);
  }, []);

  const addPaymentRow = useCallback((defaultMethod: PaymentMethod = 'UPI') => {
    setRows((prev) => [
      ...prev,
      { id: `tender-${rowCounter++}`, paymentMethod: defaultMethod, amount: '0.00' },
    ]);
  }, []);

  const updatePaymentRow = useCallback((id: string, patch: Partial<SplitPaymentRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);

  const removePaymentRow = useCallback((id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  }, []);

  const summary = useMemo(() => {
    const due = parseDecimal(orderBalanceDue);
    const totalEntered = rows.reduce(
      (acc, row) => addDecimal(acc, parseDecimal(row.amount || '0')),
      new Decimal(0),
    );
    const difference = subtractDecimal(due, totalEntered);
    const isBalanced = difference.abs().lte(new Decimal('0.00'));
    const changeDue = totalEntered.gt(due) ? subtractDecimal(totalEntered, due) : new Decimal(0);

    return {
      due,
      totalEntered: toDecimalString(totalEntered),
      remaining: toDecimalString(difference.gt(0) ? difference : new Decimal(0)),
      changeDue: toDecimalString(changeDue),
      isBalanced: totalEntered.gt(0) && totalEntered.lte(due),
      isExactMatch: isBalanced && totalEntered.gt(0),
    };
  }, [rows, orderBalanceDue]);

  return {
    paymentRows: rows,
    resetRows,
    addPaymentRow,
    updatePaymentRow,
    removePaymentRow,
    ...summary,
  };
}
