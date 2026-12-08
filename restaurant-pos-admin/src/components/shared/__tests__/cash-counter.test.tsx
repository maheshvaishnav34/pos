import { CashDenominationCounter } from '@/components/shared/CashDenominationCounter.js';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

describe('CashDenominationCounter', () => {
  it('calculates total counted cash and variance accurately using decimal math', () => {
    const onChange = vi.fn();
    render(<CashDenominationCounter expectedAmount="1500.00" onChange={onChange} />);

    const fiveHundredInput = screen.getByLabelText('₹500');
    fireEvent.change(fiveHundredInput, { target: { value: '2' } });

    const hundredInput = screen.getByLabelText('₹100');
    fireEvent.change(hundredInput, { target: { value: '3' } });

    const lastCall = onChange.mock.calls.at(-1)?.[0];
    expect(lastCall?.totalCounted).toBe('1300.00');
    expect(lastCall?.variance).toBe('-200.00');
    expect(screen.getByText(/Shortage/i)).toBeInTheDocument();
  });
});
