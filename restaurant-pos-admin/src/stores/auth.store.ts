import type { AuthenticatedUser } from '@/types/auth.types.js';
import { create } from 'zustand';

export type AuthSessionStatus = 'bootstrapping' | 'authenticated' | 'unauthenticated';

interface AuthState {
  accessToken: string | null;
  user: AuthenticatedUser | null;
  status: AuthSessionStatus;
  setSession: (payload: { accessToken: string; user: AuthenticatedUser }) => void;
  setAccessToken: (accessToken: string) => void;
  setUser: (user: AuthenticatedUser) => void;
  setStatus: (status: AuthSessionStatus) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  status: 'bootstrapping',
  setSession: ({ accessToken, user }) =>
    set({
      accessToken,
      user,
      status: 'authenticated',
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) => set({ user }),
  setStatus: (status) => set({ status }),
  clearSession: () =>
    set({
      accessToken: null,
      user: null,
      status: 'unauthenticated',
    }),
}));
