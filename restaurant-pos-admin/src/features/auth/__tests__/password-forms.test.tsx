import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChangePasswordForm } from '../components/ChangePasswordForm.js';
import { ResetPasswordForm } from '../components/ResetPasswordForm.js';

const mockUser: AuthenticatedUser = {
  id: '33333333-3333-4333-8333-333333333333',
  name: 'Owner',
  email: 'owner@spicegarden.in',
  username: 'owner1',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [],
  permissions: ['dashboard.view'],
  businesses: [],
  outlets: [],
};

let resetPayloadSpy: Record<string, unknown> | null = null;
let changePayloadSpy: Record<string, unknown> | null = null;

const server = setupServer(
  http.post('/api/v1/auth/reset-password', async ({ request }) => {
    resetPayloadSpy = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Password reset successfully',
      data: { reset: true },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/reset-password',
    });
  }),
  http.post('/api/v1/auth/change-password', async ({ request }) => {
    changePayloadSpy = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Password changed successfully',
      data: { changed: true },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/change-password',
    });
  }),
);

function renderFlow(ui: React.ReactNode, initialEntries: string[]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().clearSession();
  resetPayloadSpy = null;
  changePayloadSpy = null;
});
afterAll(() => server.close());

describe('ResetPasswordForm & ChangePasswordForm', () => {
  it('prefills reset token from query string and redirects to /login on completion', async () => {
    const token = 'a'.repeat(32);
    const user = userEvent.setup();

    renderFlow(
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordForm />} />
        <Route path="/login" element={<div>Login Target</div>} />
      </Routes>,
      [`/reset-password?token=${token}`],
    );

    expect(screen.getByLabelText(/Reset Token/i)).toHaveValue(token);
    await user.type(screen.getByLabelText(/New Password/i), 'ResetStrong@123');
    await user.click(screen.getByRole('button', { name: 'Reset Password' }));

    await waitFor(() => {
      expect(screen.getByText('Login Target')).toBeInTheDocument();
    });
    expect(resetPayloadSpy).toEqual({
      token,
      newPassword: 'ResetStrong@123',
    });
  });

  it('rejects identical new password locally and clears session after password change', async () => {
    useAuthStore.getState().setSession({
      accessToken: 'active-token',
      user: mockUser,
    });
    const user = userEvent.setup();

    renderFlow(
      <Routes>
        <Route path="/profile" element={<ChangePasswordForm />} />
        <Route path="/login" element={<div>Re-auth Login</div>} />
      </Routes>,
      ['/profile'],
    );

    await user.type(screen.getByLabelText(/Current Password/i), 'OldStrong@123');
    await user.type(screen.getByLabelText(/New Password/i), 'OldStrong@123');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => {
      expect(
        screen.getByText('New password must be different from your current password.'),
      ).toBeInTheDocument();
    });

    await user.clear(screen.getByLabelText(/New Password/i));
    await user.type(screen.getByLabelText(/New Password/i), 'NewStrong@456');
    await user.click(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => {
      expect(screen.getByText('Re-auth Login')).toBeInTheDocument();
    });
    expect(changePayloadSpy).toEqual({
      currentPassword: 'OldStrong@123',
      newPassword: 'NewStrong@456',
    });
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });
});
