import { queryKeys } from '@/lib/query-keys.js';
import { createAdminSocket } from '@/lib/socket.js';
import { useAuthStore } from '@/stores/auth.store.js';
import {
  type KOT,
  type KotStatus,
  type OrderType,
  useKitchenStore,
} from '@/stores/kitchen.store.js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

interface KotNewEventPayload {
  kotId: string;
  kotNumber: string;
  outletId: string;
  stationCode: string | null;
  items: Array<{
    id: string;
    menuItemId: string;
    categoryId: string | null;
    name: string;
    variantName: string | null;
    quantity: number;
  }>;
  orderId?: string;
  orderNumber: string;
  tableNumber: string | null;
  orderType: OrderType;
  createdAt: string;
}

interface KotStatusChangedPayload {
  kotId: string;
  kotNumber?: string;
  status: KotStatus;
  outletId: string;
  stationCode?: string | null;
  rejectReason?: string | null;
  updatedAt: string;
}

function playKdsBeep(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 520;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
    window.setTimeout(() => {
      void ctx.close();
    }, 350);
  } catch {
    // Ignore audio context autoplay errors
  }
}

export function useKdsSocket(outletId: string | null, stationCode?: string | null) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();
  const isConnected = useKitchenStore((s) => s.isConnected);
  const soundEnabled = useKitchenStore((s) => s.soundEnabled);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    if (!outletId || !accessToken) {
      useKitchenStore.getState().setConnected(false);
      return;
    }

    const socket = createAdminSocket();
    const deviceId = `web-kds-${outletId.slice(0, 8)}`;

    const joinRoom = () => {
      socket.emit('kitchen:join', {
        outletId,
        ...(stationCode ? { stationCode } : {}),
        deviceId,
      });
    };

    socket.on('connect', () => {
      useKitchenStore.getState().setConnected(true);
      joinRoom();
    });

    socket.on('disconnect', () => {
      useKitchenStore.getState().setConnected(false);
    });

    socket.on('kot:new', (payload: KotNewEventPayload) => {
      if (payload.outletId !== outletId) return;
      const newKot: KOT = {
        id: payload.kotId,
        orderId: payload.orderId ?? '',
        outletId: payload.outletId,
        kotNumber: payload.kotNumber,
        status: 'SENT',
        stationCode: payload.stationCode,
        sentAt:
          typeof payload.createdAt === 'string' ? payload.createdAt : new Date().toISOString(),
        acceptedAt: null,
        preparedAt: null,
        readyAt: null,
        bumpedAt: null,
        rejectedAt: null,
        rejectReason: null,
        refiredFromKotId: null,
        createdById: '',
        order: {
          id: payload.orderId ?? '',
          orderNumber: payload.orderNumber,
          orderType: payload.orderType,
          status: 'CONFIRMED',
          tableId: null,
          tableNumber: payload.tableNumber,
        },
        items: payload.items.map((item) => ({
          id: item.id,
          menuItemId: item.menuItemId,
          categoryId: item.categoryId,
          name: item.name,
          variantName: item.variantName,
          quantity: item.quantity,
          status: 'SENT_TO_KITCHEN',
        })),
        createdAt:
          typeof payload.createdAt === 'string' ? payload.createdAt : new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      useKitchenStore.getState().addKot(newKot);
      if (soundRef.current) {
        playKdsBeep();
      }
      toast.info(`New KOT ${payload.kotNumber} (${payload.orderNumber})`);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.kitchen.kds(outletId, stationCode),
      });
    });

    socket.on('kot:status_changed', (payload: KotStatusChangedPayload) => {
      if (payload.outletId !== outletId) return;
      useKitchenStore.getState().updateKot(payload.kotId, {
        status: payload.status,
        rejectReason: payload.rejectReason ?? null,
        updatedAt:
          typeof payload.updatedAt === 'string' ? payload.updatedAt : new Date().toISOString(),
      });
    });

    socket.on('order:status_changed', () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.all });
    });

    socket.on('table:status_changed', () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.kitchen.kds(outletId, stationCode),
      });
    });

    socket.connect();

    return () => {
      socket.emit('kitchen:leave', {
        outletId,
        ...(stationCode ? { stationCode } : {}),
      });
      socket.disconnect();
      useKitchenStore.getState().setConnected(false);
    };
  }, [outletId, stationCode, accessToken, queryClient]);

  return { isConnected };
}
