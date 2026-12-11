import { env } from '@/config/env.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { io, type Socket } from 'socket.io-client';

/**
 * Infrastructure WebSocket transport factory prepared per recommended stack.
 * Connections remain opt-in (`autoConnect: false`) with JWT handshake auth.
 */
export function createAdminSocket(namespace = ''): Socket {
  const normalizedNamespace = namespace.startsWith('/') ? namespace : `/${namespace}`;
  const targetUrl =
    namespace.length > 0
      ? `${env.VITE_WS_URL.replace(/\/$/, '')}${normalizedNamespace}`
      : env.VITE_WS_URL;

  const isServerlessHost = /\.vercel\.app(?:[:/]|$)/i.test(env.VITE_WS_URL);

  const socket = io(targetUrl, {
    autoConnect: false,
    reconnection: !isServerlessHost,
    withCredentials: true,
    transports: ['websocket', 'polling'],
    auth: (cb) => {
      cb({ token: useAuthStore.getState().accessToken });
    },
  });

  // Vercel serverless functions do not support persistent WebSocket upgrades;
  // keep connect() a safe no-op to avoid repeated console connection errors.
  if (isServerlessHost) {
    socket.connect = () => socket;
  }

  return socket;
}
