import { PermissionGate } from '@/components/guards/PermissionGate.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.js';
import { LoginPage } from '../pages/LoginPage.js';
import { ProfileSecurityPage } from '../pages/ProfileSecurityPage.js';

const cashierUser: AuthenticatedUser = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Rohan Cashier',
  email: 'cashier@spicegarden.in',
  username: 'cashier1',
  phone: '+919876543210',
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 50,
  roles: [
    {
      id: 'r-1',
      code: 'CASHIER',
      name: 'Cashier',
      scope: 'OUTLET',
      hierarchyLevel: 50,
      businessId: 'b-1',
      outletId: 'o-1',
    },
  ],
  permissions: [PERMISSIONS.POS_VIEW, PERMISSIONS.POS_CREATE_ORDER],
  businesses: [{ businessId: 'b-1', isOwner: false, isActive: true }],
  outlets: [{ outletId: 'o-1', businessId: 'b-1', isActive: true }],
};

let logoutBodySpy: Record<string, unknown> | null = null;

const server = setupServer(
  http.post('/api/v1/auth/login', async ({ request }) => {
    const body = (await request.json()) as { identifier: string; password: string };
    if (body.identifier === 'ratelimit@test.com') {
      return HttpResponse.json(
        {
          success: false,
          statusCode: 429,
          error: 'Too Many Requests',
          message: 'Rate limit exceeded',
          timestamp: new Date().toISOString(),
          path: '/api/v1/auth/login',
        },
        { status: 429 },
      );
    }
    if (body.password !== 'StrongPass@123') {
      return HttpResponse.json(
        {
          success: false,
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Invalid credentials',
          timestamp: new Date().toISOString(),
          path: '/api/v1/auth/login',
        },
        { status: 401 },
      );
    }

    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Authentication successful',
      data: {
        accessToken: 'jwt-access-token',
        refreshToken: 'jwt-refresh-token',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
        user: cashierUser,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/login',
    });
  }),
  http.post('/api/v1/auth/forgot-password', () =>
    HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Password reset request processed',
      data: {
        accepted: true,
        message:
          'If an account with that email exists, password reset instructions have been sent.',
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/forgot-password',
    }),
  ),
  http.post('/api/v1/auth/logout', async ({ request }) => {
    logoutBodySpy = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Logged out',
      data: { loggedOut: true },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/logout',
    });
  }),
);

function renderWithQuery(ui: React.ReactNode, initialEntries: string[] = ['/login']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  });
  server.listen({ onUnhandledRequest: 'error' });
});

afterEach(() => {
  server.resetHandlers();
  useAuthStore.getState().clearSession();
  window.localStorage.clear();
  logoutBodySpy = null;
});

afterAll(() => server.close());

describe('Frontend Admin Step 2: Auth & RBAC flows', () => {
  it('logs in Cashier, stores JWT in memory only, and routes Cashier safely to /profile', async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/profile" element={<div>Profile Workspace</div>} />
      </Routes>,
    );

    await user.type(screen.getByLabelText(/Email or Username/i), 'cashier1');
    await user.type(screen.getByLabelText(/^Password/i), 'StrongPass@123');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByText('Profile Workspace')).toBeInTheDocument();
    });
    expect(useAuthStore.getState().accessToken).toBe('jwt-access-token');
    expect(window.localStorage.length).toBe(0);
  });

  it('shows accessible error alert on invalid credentials and 429 throttle limit', async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <Routes>
        <Route path="/login" element={<LoginPage />} />
      </Routes>,
    );

    await user.type(screen.getByLabelText(/Email or Username/i), 'cashier1');
    await user.type(screen.getByLabelText(/^Password/i), 'WrongPassword');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid credentials');
    });

    await user.clear(screen.getByLabelText(/Email or Username/i));
    await user.type(screen.getByLabelText(/Email or Username/i), 'ratelimit@test.com');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Too many login attempts/i);
    });
  });

  it('renders non-disclosing confirmation on ForgotPasswordPage', async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <Routes>
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Routes>,
      ['/forgot-password'],
    );

    await user.type(screen.getByLabelText(/Registered Email/i), 'unknown@restaurant.com');
    await user.click(screen.getByRole('button', { name: /Send Reset Instructions/i }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'If an account with that email exists, password reset instructions have been sent.',
      );
    });
  });

  it('blocks restricted routes via PermissionGate for Cashier while rendering Profile & Logout All', async () => {
    useAuthStore.getState().setSession({
      accessToken: 'jwt-access-token',
      user: cashierUser,
    });
    const user = userEvent.setup();

    renderWithQuery(
      <Routes>
        <Route
          path="/users"
          element={
            <PermissionGate routeLevel permissions={[PERMISSIONS.USERS_MANAGE]}>
              <div>Users Admin</div>
            </PermissionGate>
          }
        />
        <Route path="/profile" element={<ProfileSecurityPage />} />
        <Route path="/login" element={<div>Login View</div>} />
      </Routes>,
      ['/users'],
    );

    expect(screen.getByText('403 — Access Restricted')).toBeInTheDocument();
    expect(screen.queryByText('Users Admin')).not.toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Back to My Profile/i }));
    await waitFor(() => {
      expect(screen.getByText('Rohan Cashier')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Revoke All Sessions/i }));
    await user.click(screen.getByRole('button', { name: /Sign Out Everywhere/i }));

    await waitFor(() => {
      expect(screen.getByText('Login View')).toBeInTheDocument();
    });
    expect(logoutBodySpy).toEqual({ allSessions: true });
    expect(useAuthStore.getState().status).toBe('unauthenticated');
  });
});
