import type { ApiErrorDetail, ApiErrorResponse } from '@/types/api.types.js';
import axios from 'axios';

export class AppApiError extends Error {
  readonly statusCode: number;
  readonly error: string;
  readonly details?: ApiErrorDetail[] | Record<string, unknown>;
  readonly path?: string;
  readonly requestId?: string;

  constructor(params: {
    statusCode: number;
    error: string;
    message: string;
    details?: ApiErrorDetail[] | Record<string, unknown>;
    path?: string;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'AppApiError';
    this.statusCode = params.statusCode;
    this.error = params.error;
    this.details = params.details;
    this.path = params.path;
    this.requestId = params.requestId;
  }

  getFieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) {
      return {};
    }
    const mapped: Record<string, string> = {};
    for (const item of this.details) {
      if (item.field && !mapped[item.field]) {
        mapped[item.field] = item.message;
      }
    }
    return mapped;
  }
}

function isApiErrorPayload(value: unknown): value is ApiErrorResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    (value as { success?: unknown }).success === false &&
    'statusCode' in value &&
    'message' in value
  );
}

export function parseApiError(err: unknown): AppApiError {
  if (err instanceof AppApiError) {
    return err;
  }

  if (axios.isAxiosError(err)) {
    const payload = err.response?.data;
    if (isApiErrorPayload(payload)) {
      return new AppApiError({
        statusCode: payload.statusCode,
        error: payload.error,
        message: payload.message,
        details: payload.details,
        path: payload.path,
        requestId: payload.requestId,
      });
    }

    if (err.code === 'ECONNABORTED') {
      return new AppApiError({
        statusCode: 408,
        error: 'Request Timeout',
        message: 'The server took too long to respond. Please try again.',
      });
    }

    if (!err.response) {
      return new AppApiError({
        statusCode: 0,
        error: 'Network Error',
        message: 'Unable to reach the server. Check your connection or backend service.',
      });
    }

    return new AppApiError({
      statusCode: err.response.status,
      error: err.response.statusText || 'Request Failed',
      message: err.message || 'An unexpected error occurred.',
    });
  }

  if (err instanceof Error) {
    return new AppApiError({
      statusCode: 0,
      error: err.name || 'Error',
      message: err.message,
    });
  }

  return new AppApiError({
    statusCode: 0,
    error: 'Unknown Error',
    message: 'An unexpected error occurred.',
  });
}
