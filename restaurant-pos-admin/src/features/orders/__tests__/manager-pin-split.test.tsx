import { ManagerPinDialog } from '@/components/shared/ManagerPinDialog.js';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

describe('ManagerPinDialog', () => {
  beforeAll(() => {
    if (!HTMLDialogElement.prototype.showModal) {
      HTMLDialogElement.prototype.showModal = function showModal() {
        this.open = true;
      };
    }
    if (!HTMLDialogElement.prototype.close) {
      HTMLDialogElement.prototype.close = function close() {
        this.open = false;
      };
    }
  });

  it('requires reason and PIN >= 4 digits before invoking onAuthorize', () => {
    const onAuthorize = vi.fn();
    const { container } = render(
      <ManagerPinDialog open={true} onOpenChange={vi.fn()} onAuthorize={onAuthorize} />,
    );

    const submitBtn = screen.getByRole('button', { name: /Authorize & Continue/i });
    expect(submitBtn).toBeDisabled();

    const reasonInput = screen.getByLabelText(/Approval Reason/i);
    fireEvent.change(reasonInput, { target: { value: 'VIP guest courtesy' } });
    expect(submitBtn).toBeDisabled();

    const otpInput = container.querySelector('input') as HTMLInputElement | null;
    if (!otpInput) throw new Error('Expected OTP input inside ManagerPinDialog');
    fireEvent.change(otpInput, { target: { value: '1234' } });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.submit(submitBtn.closest('form')!);

    expect(onAuthorize).toHaveBeenCalledWith({
      pin: '1234',
      reason: 'VIP guest courtesy',
    });
  });
});
