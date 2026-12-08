import { apiGet, apiPost } from '@/lib/api-client.js';
import type {
  AuthenticatedUser,
  AuthTokensResponse,
  ForgotPasswordResponse,
  LoginRequest,
} from '@/types/auth.types.js';

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export const authApi = {
  login: (payload: LoginRequest) =>
    apiPost<AuthTokensResponse, LoginRequest>('/auth/login', payload),

  refresh: (refreshToken?: string) =>
    apiPost<AuthTokensResponse, { refreshToken?: string }>('/auth/refresh', {
      ...(refreshToken ? { refreshToken } : {}),
    }),

  logout: (allSessions = false) =>
    apiPost<{ loggedOut: true }, { allSessions: boolean }>('/auth/logout', { allSessions }),

  me: () => apiGet<AuthenticatedUser>('/auth/me'),

  changePassword: (payload: ChangePasswordRequest) =>
    apiPost<{ changed: true }, ChangePasswordRequest>('/auth/change-password', payload),

  forgotPassword: (email: string) =>
    apiPost<ForgotPasswordResponse, { email: string }>('/auth/forgot-password', { email }),

  resetPassword: (payload: ResetPasswordRequest) =>
    apiPost<{ reset: true }, ResetPasswordRequest>('/auth/reset-password', payload),
};
