import { AppApiError, parseApiError } from '@/lib/api-error.js';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';

describe('api-error parser', () => {
  it('parses NestJS ApiErrorResponse validation details into field error map', () => {
    const axiosErr = new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 400,
      statusText: 'Bad Request',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        success: false,
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details: [
          { field: 'businessCode', message: 'businessCode must be uppercase' },
          { field: 'email', message: 'email must be valid' },
        ],
        timestamp: '2026-11-28T00:00:00.000Z',
        path: '/api/v1/businesses',
        requestId: 'req-123',
      },
    });

    const parsed = parseApiError(axiosErr);
    expect(parsed).toBeInstanceOf(AppApiError);
    expect(parsed.statusCode).toBe(400);
    expect(parsed.requestId).toBe('req-123');
    expect(parsed.getFieldErrors()).toEqual({
      businessCode: 'businessCode must be uppercase',
      email: 'email must be valid',
    });
  });

  it('handles network disconnect cleanly', () => {
    const netErr = new AxiosError('Network Error', 'ERR_NETWORK');
    const parsed = parseApiError(netErr);
    expect(parsed.statusCode).toBe(0);
    expect(parsed.error).toBe('Network Error');
  });
});
