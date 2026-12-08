import {
  apiGet,
  isApiSuccessEnvelope,
  refreshAccessTokenSingleFlight,
  unwrapApiResponse,
} from '@/lib/api-client.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { AuthenticatedUser } from '@/types/auth.types.js';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const mockUser: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Owner User',
  email: 'owner@restaurant.com',
  username: 'owner',
  phone: null,
  status: 'ACTIVE',
  isSuperAdmin: false,
  highestHierarchyLevel: 10,
  roles: [],
  permissions: ['dashboard.view'],
  businesses: [],
  outlets: [],
};

let refreshCount = 0;

const server = setupServer(
  http.get('/api/v1/protected-item', ({ request }) => {
    const auth = request.headers.get('authorization');
    if (auth !== 'Bearer fresh-token') {
      return HttpResponse.json(
        {
          success: false,
          statusCode: 401,
          error: 'Unauthorized',
          message: 'Expired token',
          timestamp: new Date().toISOString(),
          path: '/api/v1/protected-item',
        },
        { status: 401 },
      );
    }
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'OK',
      data: { ok: true },
      timestamp: new Date().toISOString(),
      path: '/api/v1/protected-item',
    });
  }),
  http.post('/api/v1/auth/refresh', () => {
    refreshCount += 1;
    return HttpResponse.json({
      success: true,
      statusCode: 200,
      message: 'Tokens refreshed',
      data: {
        accessToken: 'fresh-token',
        refreshToken: 'fresh-refresh',
        tokenType: 'Bearer',
        expiresInSeconds: 900,
        user: mockUser,
      },
      timestamp: new Date().toISOString(),
      path: '/api/v1/auth/refresh',
    });
  }),
);

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  refreshCount = 0;
  useAuthStore.getState().clearSession();
});
afterAll(() => server.close());

describe('api-client', () => {
  beforeEach(() => {
    useAuthStore.getState().setSession({
      accessToken: 'expired-token',
      user: mockUser,
    });
  });

  it('unwraps NestJS ApiSuccessResponse envelope cleanly', () => {
    const envelope = {
      success: true as const,
      statusCode: 200,
      message: 'ok',
      data: { id: 'abc' },
      timestamp: '2026-11-28T00:00:00.000Z',
      path: '/api/v1/health',
    };
    expect(isApiSuccessEnvelope(envelope)).toBe(true);
    expect(unwrapApiResponse(envelope)).toEqual({ id: 'abc' });
    expect(unwrapApiResponse('raw-csv-text')).toBe('raw-csv-text');
  });

  it('deduplicates concurrent 401 refresh requests into one single-flight refresh', async () => {
    const [res1, res2] = await Promise.all([
      apiGet<{ ok: boolean }>('/protected-item'),
      apiGet<{ ok: boolean }>('/protected-item'),
    ]);

    expect(res1).toEqual({ ok: true });
    expect(res2).toEqual({ ok: true });
    expect(refreshCount).toBe(1);
    expect(useAuthStore.getState().accessToken).toBe('fresh-token');
  });

  it('clears auth session when refresh fails', async () => {
    server.use(
      http.post('/api/v1/auth/refresh', () =>
        HttpResponse.json(
          {
            success: false,
            statusCode: 401,
            error: 'Unauthorized',
            message: 'Refresh expired',
            timestamp: new Date().toISOString(),
            path: '/api/v1/auth/refresh',
          },
          { status: 401 },
        ),
      ),
    );

    await expect(refreshAccessTokenSingleFlight()).rejects.toThrow('Refresh expired');
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
