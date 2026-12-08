import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { type KOT, type KotItem, useKitchenStore } from '@/stores/kitchen.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  RefreshCw,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { kitchenApi } from '../api/kitchen.api.js';
import { KitchenLoadBar } from '../components/KitchenLoadBar.js';
import { KotTicketGrid } from '../components/KotTicketGrid.js';
import { PrepStepModal } from '../components/PrepStepModal.js';
import { StationSelector } from '../components/StationSelector.js';
import { useKdsSocket } from '../hooks/useKdsSocket.js';
import { useKotActions } from '../hooks/useKotActions.js';

export function KitchenDisplayPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canManageKot = hasPermission(user, PERMISSIONS.KITCHEN_MANAGE_KOT);

  const kotList = useKitchenStore((s) => s.kotList);
  const selectedStationCode = useKitchenStore((s) => s.selectedStationCode);
  const soundEnabled = useKitchenStore((s) => s.soundEnabled);
  const setKotList = useKitchenStore((s) => s.setKotList);
  const setStationCode = useKitchenStore((s) => s.setStationCode);
  const setSoundEnabled = useKitchenStore((s) => s.setSoundEnabled);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<KOT | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [inspectItem, setInspectItem] = useState<KotItem | null>(null);

  const { isConnected } = useKdsSocket(outletId, selectedStationCode);
  const { advanceKot, isAdvancing, rejectKot, isRejecting, refireKot, isRefiring } =
    useKotActions(outletId);

  const stationsQuery = useQuery({
    queryKey: outletId ? queryKeys.kitchen.stations(outletId) : ['kitchen', 'stations', 'none'],
    queryFn: () => kitchenApi.getStations(outletId!),
    enabled: Boolean(outletId),
  });

  const kdsQuery = useQuery({
    queryKey: outletId
      ? queryKeys.kitchen.kds(outletId, selectedStationCode)
      : ['kitchen', 'kds', 'none'],
    queryFn: () => kitchenApi.getKdsBootstrap(outletId!, selectedStationCode),
    enabled: Boolean(outletId),
    refetchInterval: isConnected ? 60_000 : 10_000,
  });

  useEffect(() => {
    if (kdsQuery.data?.activeKots) {
      setKotList(kdsQuery.data.activeKots);
    }
  }, [kdsQuery.data, setKotList]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may block fullscreen outside user gesture
    }
  };

  const visibleKots = useMemo(() => {
    if (!selectedStationCode) return kotList;
    return kotList.filter((k) => k.stationCode === selectedStationCode);
  }, [kotList, selectedStationCode]);

  if (!outletId) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] p-6">
        <div className="mb-4">
          <Button variant="outline" asChild>
            <Link to="/dashboard">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Admin
            </Link>
          </Button>
        </div>
        <TenantScopeRequiredNotice scope="outlet" moduleName="Kitchen Display System (KDS)" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-slate-100 lg:p-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            asChild
            className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <Link to="/kitchen/stations">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Admin
            </Link>
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">Kitchen Display System</h1>
            <p className="text-xs text-slate-400">
              {visibleKots.length} active ticket{visibleKots.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              isConnected
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
            }`}
          >
            {isConnected ? (
              <>
                <Wifi className="size-3.5" aria-hidden="true" />
                Live WS Connected
              </>
            ) : (
              <>
                <WifiOff className="size-3.5" aria-hidden="true" />
                Reconnecting...
              </>
            )}
          </span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            {soundEnabled ? (
              <Volume2 className="size-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <VolumeX className="size-4 text-slate-400" aria-hidden="true" />
            )}
            {soundEnabled ? 'Sound On' : 'Muted'}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void kdsQuery.refetch()}
            className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw
              className={`size-4 ${kdsQuery.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Sync
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void toggleFullscreen()}
            className="border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            {isFullscreen ? (
              <Minimize2 className="size-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="size-4" aria-hidden="true" />
            )}
            {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          </Button>
        </div>
      </header>

      {!isConnected ? (
        <div
          role="status"
          className="mb-4 rounded-xl border border-amber-500/40 bg-amber-950/50 px-4 py-2.5 text-xs font-medium text-amber-200"
        >
          WebSocket reconnecting... Active KOT queue remains visible using polling fallback.
        </div>
      ) : null}

      <KitchenLoadBar kots={kotList} stations={stationsQuery.data ?? []} />

      <div className="mb-5">
        <StationSelector
          stations={stationsQuery.data ?? []}
          selectedStationCode={selectedStationCode}
          onSelect={setStationCode}
        />
      </div>

      <KotTicketGrid
        kots={visibleKots}
        canManageKot={canManageKot}
        isBusy={isAdvancing || isRejecting || isRefiring}
        onAdvance={(kotId, status) => advanceKot({ kotId, currentStatus: status })}
        onReject={(kot) => {
          setRejectTarget(kot);
          setRejectReason('');
        }}
        onRefire={(kotId) => refireKot({ kotId })}
        onInspectItem={setInspectItem}
      />

      <PrepStepModal item={inspectItem} onClose={() => setInspectItem(null)} />

      <SideDrawer
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null);
        }}
        title={`Reject KOT ${rejectTarget?.kotNumber ?? ''}`}
        description="Enter a mandatory reason (minimum 2 characters) before rejecting this ticket."
        size="md"
        isBusy={isRejecting}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectTarget) return;
            const cleanReason = rejectReason.trim() || 'Rejected from kitchen display';
            rejectKot(
              { kotId: rejectTarget.id, reason: cleanReason },
              { onSuccess: () => setRejectTarget(null) },
            );
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="kot-reject-reason" className="block text-sm font-medium">
              Rejection Reason *
            </label>
            <Input
              id="kot-reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Paneer out of stock"
              minLength={2}
              required
              autoFocus
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={isRejecting}>
              {isRejecting ? 'Rejecting...' : 'Confirm Reject'}
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
