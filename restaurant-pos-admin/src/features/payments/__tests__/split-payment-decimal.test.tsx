import { addDecimal, decimalEquals, subtractDecimal, toDecimalString } from '@/lib/decimal.js';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SplitPaymentForm } from '../components/SplitPaymentForm.js';

describe('decimal math & SplitPaymentForm', () => {
  it('avoids floating-point drift on decimal arithmetic', () => {
    const sum = addDecimal('0.1', '0.2');
    expect(decimalEquals(sum, '0.30')).toBe(true);
    expect(toDecimalString(sum)).toBe('0.30');

    const diff = subtractDecimal('499.50', '199.25');
    expect(toDecimalString(diff)).toBe('300.25');
  });

  it('validates balanced split tenders and submits exact fixed-2 decimal amounts', () => {
    const onSubmit = vi.fn();
    render(<SplitPaymentForm orderBalanceDue="500.00" isSubmitting={false} onSubmit={onSubmit} />);

    // Initial single row defaults to full due amount
    const submitBtn = screen.getByRole('button', { name: /Collect/i });
    expect(submitBtn).not.toBeDisabled();

    // Add a split tender row (starts at 0.00) and adjust first row to 300.00 -> underpaid, disabled
    fireEvent.click(screen.getByRole('button', { name: /Add Split Tender/i }));

    const amountInputs = screen.getAllByLabelText(/Amount \(INR\)/i);
    expect(amountInputs).toHaveLength(2);

    const firstInput = amountInputs[0];
    const secondInput = amountInputs[1];
    if (!firstInput || !secondInput) {
      throw new Error('Expected two tender inputs');
    }

    // Partial tender (300 + 150 = 450 vs 500 due) shows 50.00 remaining
    fireEvent.change(firstInput, { target: { value: '300.00' } });
    fireEvent.change(secondInput, { target: { value: '150.00' } });
    expect(screen.getByText('Remaining After Payment').nextElementSibling).toHaveTextContent(
      /50\.00/,
    );

    // Overpayment (300 + 250 = 550 > 500 due) disables Collect button
    fireEvent.change(secondInput, { target: { value: '250.00' } });
    expect(screen.getByRole('button', { name: /Collect/i })).toBeDisabled();

    // Balance second tender to 200.00 -> total 500.00 (0.00 remaining)
    fireEvent.change(secondInput, { target: { value: '200.00' } });
    expect(screen.getByRole('button', { name: /Collect/i })).not.toBeDisabled();

    fireEvent.submit(submitBtn.closest('form')!);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith([
      { paymentMethod: 'CASH', amount: '300.00', referenceNumber: undefined },
      { paymentMethod: 'UPI', amount: '200.00', referenceNumber: undefined },
    ]);
  });
});
