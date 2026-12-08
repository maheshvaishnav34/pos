import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

beforeAll(() => {
  // jsdom does not implement HTMLDialogElement.showModal / close natively
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  });
});

describe('ConfirmDialog', () => {
  it('renders native modal dialog and invokes confirm/cancel actions', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Suspend Business"
        description="Are you sure you want to suspend this business?"
        variant="destructive"
        confirmLabel="Suspend"
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Suspend Business' })).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Suspend' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
