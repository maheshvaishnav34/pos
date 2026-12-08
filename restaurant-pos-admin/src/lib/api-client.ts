import { env } from '@/config/env.js';
import { useAuthStore } from '@/stores/auth.store.js';
import type { ApiSuccessResponse } from '@/types/api.types.js';
import type { AuthTokensResponse } from '@/types/auth.types.js';
import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { parseApiError } from './api-error.js';

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function isApiSuccessEnvelope<T>(payload: unknown): payload is ApiSuccessResponse<T> {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'success' in payload &&
    (payload as { success?: unknown }).success === true &&
    'data' in payload
  );
}

export function unwrapApiResponse<T>(payload: ApiSuccessResponse<T> | T): T {
  if (isApiSuccessEnvelope<T>(payload)) {
    return payload.data;
  }
  return payload;
}

export const httpClient = axios.create({
  baseURL: env.VITE_API_BASE_URL,
  withCredentials: true,
  timeout: 20_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

let activeRefreshPromise: Promise<string> | null = null;

export async function refreshAccessTokenSingleFlight(): Promise<string> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = axios
    .post<ApiSuccessResponse<AuthTokensResponse> | AuthTokensResponse>(
      `${env.VITE_API_BASE_URL}/auth/refresh`,
      {},
      {
        withCredentials: true,
        timeout: 15_000,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': generateRequestId(),
        },
      },
    )
    .then((response) => {
      const tokens = unwrapApiResponse<AuthTokensResponse>(response.data);
      useAuthStore.getState().setSession({
        accessToken: tokens.accessToken,
        user: tokens.user,
      });
      return tokens.accessToken;
    })
    .catch((error: unknown) => {
      useAuthStore.getState().clearSession();
      throw parseApiError(error);
    })
    .finally(() => {
      activeRefreshPromise = null;
    });

  return activeRefreshPromise;
}

httpClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (!config.headers['X-Request-Id']) {
    config.headers['X-Request-Id'] = generateRequestId();
  }
  return config;
});

httpClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(parseApiError(error));
    }

    const originalRequest = error.config as RetryableRequestConfig;
    const status = error.response?.status;
    const requestUrl = originalRequest.url ?? '';
    const isAuthBypassEndpoint =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/refresh');

    if (status === 401 && !originalRequest._retry && !isAuthBypassEndpoint) {
      originalRequest._retry = true;
      try {
        const freshToken = await refreshAccessTokenSingleFlight();
        originalRequest.headers.Authorization = `Bearer ${freshToken}`;
        return httpClient.request(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    if (status === 402 && typeof window !== 'undefined') {
      const payload = error.response?.data as
        { message?: string; limitType?: string; currentUsage?: number; limit?: number } | undefined;
      window.dispatchEvent(
        new CustomEvent('pos:subscription-limit', {
          detail: {
            message: payload?.message ?? 'Your subscription plan limit has been reached.',
            limitType: payload?.limitType,
            currentUsage: payload?.currentUsage,
            limit: payload?.limit,
          },
        }),
      );
    }

    return Promise.reject(parseApiError(error));
  },
);

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await httpClient.get<ApiSuccessResponse<T> | T>(url, config);
  return unwrapApiResponse<T>(response.data);
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await httpClient.post<ApiSuccessResponse<T> | T>(url, body, config);
  return unwrapApiResponse<T>(response.data);
}

export async function apiPatch<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await httpClient.patch<ApiSuccessResponse<T> | T>(url, body, config);
  return unwrapApiResponse<T>(response.data);
}

export async function apiPut<T, B = unknown>(
  url: string,
  body?: B,
  config?: AxiosRequestConfig,
): Promise<T> {
  const response = await httpClient.put<ApiSuccessResponse<T> | T>(url, body, config);
  return unwrapApiResponse<T>(response.data);
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await httpClient.delete<ApiSuccessResponse<T> | T>(url, config);
  return unwrapApiResponse<T>(response.data);
}

export async function apiGetBlob(url: string, config?: AxiosRequestConfig): Promise<Blob> {
  const response = await httpClient.get<Blob>(url, {
    ...config,
    responseType: 'blob',
  });
  return response.data;
}
