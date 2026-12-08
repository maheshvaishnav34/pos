import { type KOT, useKitchenStore } from '@/stores/kitchen.store.js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const socketHandlers = new Map<string, (...args: unknown[]) => void>();
const mockSocket = {
  on: vi.fn((event: string, cb: (...args: unknown[]) => void) => {
    socketHandlers.set(event, cb);
  }),
  emit: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
};

vi.mock('@/lib/socket.js', () => ({
  createAdminSocket: vi.fn(() => mockSocket),
}));

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: (selector: (s: { accessToken: string | null }) => unknown) =>
    selector({ accessToken: 'mock-jwt-token' }),
}));

import { useKdsSocket } from '../hooks/useKdsSocket.js';

function makeKot(id: string, status: KOT['status'] = 'SENT'): KOT {
  return {
    id,
    orderId: 'ord-1',
    outletId: 'out-1',
    kotNumber: `KOT-${id}`,
    status,
    stationCode: 'HOT_KITCHEN',
    sentAt: '2026-11-30T10:00:00Z',
    acceptedAt: null,
    preparedAt: null,
    readyAt: null,
    bumpedAt: null,
    rejectedAt: null,
    rejectReason: null,
    refiredFromKotId: null,
    createdById: 'u-1',
    items: [],
    createdAt: '2026-11-30T10:00:00Z',
    updatedAt: '2026-11-30T10:00:00Z',
  };
}

describe('useKitchenStore & useKdsSocket', () => {
  beforeEach(() => {
    socketHandlers.clear();
    vi.clearAllMocks();
    useKitchenStore.setState({
      kotList: [],
      selectedStationCode: null,
      isConnected: false,
      soundEnabled: false,
    });
  });

  it('handles addKot deduplication, updateKot, and removeKot cleanly', () => {
    const store = useKitchenStore.getState();
    store.addKot(makeKot('1', 'SENT'));
    store.addKot(makeKot('1', 'ACCEPTED'));
    expect(useKitchenStore.getState().kotList).toHaveLength(1);
    expect(useKitchenStore.getState().kotList[0]?.status).toBe('ACCEPTED');

    store.updateKot('1', { status: 'PREPARING' });
    expect(useKitchenStore.getState().kotList[0]?.status).toBe('PREPARING');

    store.removeKot('1');
    expect(useKitchenStore.getState().kotList).toHaveLength(0);
  });

  it('connects WS, emits kitchen:join, updates store on kot:new and kot:status_changed', () => {
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { unmount } = renderHook(() => useKdsSocket('out-1', 'GRILL'), { wrapper });

    expect(mockSocket.connect).toHaveBeenCalledTimes(1);

    act(() => {
      socketHandlers.get('connect')?.();
    });
    expect(useKitchenStore.getState().isConnected).toBe(true);
    expect(mockSocket.emit).toHaveBeenCalledWith('kitchen:join', {
      outletId: 'out-1',
      stationCode: 'GRILL',
      deviceId: 'web-kds-out-1',
    });

    act(() => {
      socketHandlers.get('kot:new')?.({
        kotId: 'kot-99',
        kotNumber: 'KOT-099',
        outletId: 'out-1',
        stationCode: 'GRILL',
        items: [],
        orderNumber: 'ORD-099',
        tableNumber: 'T2',
        orderType: 'DINE_IN',
        createdAt: '2026-11-30T10:05:00Z',
      });
    });

    expect(useKitchenStore.getState().kotList[0]?.id).toBe('kot-99');
    expect(useKitchenStore.getState().kotList[0]?.status).toBe('SENT');

    act(() => {
      socketHandlers.get('kot:status_changed')?.({
        kotId: 'kot-99',
        outletId: 'out-1',
        status: 'READY',
        updatedAt: '2026-11-30T10:12:00Z',
      });
    });

    expect(useKitchenStore.getState().kotList[0]?.status).toBe('READY');

    unmount();
    expect(mockSocket.emit).toHaveBeenCalledWith('kitchen:leave', {
      outletId: 'out-1',
      stationCode: 'GRILL',
    });
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  });
});
