import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: (selector: (s: { user: { permissions: string[] } | null }) => unknown) =>
    selector({ user: { permissions: ['platform.subscriptions'] } }),
}));

import { SubscriptionLimitBanner } from '../components/SubscriptionLimitBanner.js';

describe('SubscriptionLimitBanner', () => {
  it('renders banner on pos:subscription-limit (HTTP 402) event and dismisses cleanly', () => {
    render(
      <MemoryRouter>
        <SubscriptionLimitBanner />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(
        new CustomEvent('pos:subscription-limit', {
          detail: {
            message: 'Maximum outlet quota reached for Starter plan.',
            limitType: 'OUTLETS',
            currentUsage: 2,
            limit: 2,
          },
        }),
      );
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Maximum outlet quota reached for Starter plan.');
    expect(alert).toHaveTextContent('(OUTLETS: 2/2)');
    expect(screen.getByRole('link', { name: /Manage Plans/i })).toHaveAttribute(
      'href',
      '/platform/plans',
    );

    fireEvent.click(screen.getByRole('button', { name: /Dismiss subscription limit notice/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
