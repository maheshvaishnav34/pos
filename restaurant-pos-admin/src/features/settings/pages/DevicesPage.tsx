import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Pencil, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '../api/settings.api.js';
import { DeviceHeartbeatBadge } from '../components/DeviceHeartbeatBadge.js';
import type { DeviceType, HardwareDevice, UpsertDevicePayload } from '../types/settings.types.js';

export function DevicesPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.DEVICES_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<HardwareDevice | null>(null);

  const [deviceType, setDeviceType] = useState<DeviceType>('POS_TERMINAL');
  const [deviceName, setDeviceName] = useState('');
  const [deviceCode, setDeviceCode] = useState('');
  const [ipAddress, setIpAddress] = useState('');
  const [macAddress, setMacAddress] = useState('');
  const [printerType, setPrinterType] = useState('');
  const [printerWidth, setPrinterWidth] = useState('80');
  const [printerIpPort, setPrinterIpPort] = useState('');
  const [isActive, setIsActive] = useState(true);

  const query = useQuery({
    queryKey: outletId ? queryKeys.settings.devices(outletId) : ['settings', 'devices', 'none'],
    queryFn: () => settingsApi.listDevices(outletId!),
    enabled: Boolean(outletId),
  });

  const openEditor = (dev?: HardwareDevice) => {
    if (dev) {
      setEditing(dev);
      setDeviceType(dev.deviceType);
      setDeviceName(dev.deviceName);
      setDeviceCode(dev.deviceCode);
      setIpAddress(dev.ipAddress ?? '');
      setMacAddress(dev.macAddress ?? '');
      setPrinterType(dev.printerType ?? '');
      setPrinterWidth(String(dev.printerWidth ?? 80));
      setPrinterIpPort(dev.printerIpPort ?? '');
      setIsActive(dev.isActive);
    } else {
      setEditing(null);
      setDeviceType('POS_TERMINAL');
      setDeviceName('');
      setDeviceCode('');
      setIpAddress('');
      setMacAddress('');
      setPrinterType('');
      setPrinterWidth('80');
      setPrinterIpPort('');
      setIsActive(true);
    }
    setDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: UpsertDevicePayload = {
        deviceType,
        deviceName: deviceName.trim(),
        deviceCode: deviceCode.trim().toUpperCase(),
        ipAddress: ipAddress.trim() || undefined,
        macAddress: macAddress.trim() || undefined,
        printerType: deviceType === 'PRINTER' ? printerType.trim() || 'THERMAL' : undefined,
        printerWidth: deviceType === 'PRINTER' ? Number(printerWidth) || 80 : undefined,
        printerIpPort: deviceType === 'PRINTER' ? printerIpPort.trim() || undefined : undefined,
        isActive,
      };
      if (editing) {
        return settingsApi.updateDevice(outletId!, editing.id, payload);
      }
      return settingsApi.createDevice(outletId!, payload);
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success(editing ? 'Device updated' : 'Hardware device registered');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const heartbeatMutation = useMutation({
    mutationFn: (id: string) => settingsApi.sendDeviceHeartbeat(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success('Device heartbeat recorded');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const columns: ColumnDef<HardwareDevice, unknown>[] = useMemo(
    () => [
      {
        id: 'device',
        header: 'Device',
        cell: ({ row }) => (
          <div>
            <p className="font-semibold text-[var(--ink-primary)]">{row.original.deviceName}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              <code>{row.original.deviceCode}</code> • {row.original.deviceType.replace(/_/g, ' ')}
            </p>
          </div>
        ),
      },
      {
        id: 'network',
        header: 'Network / Printer',
        cell: ({ row }) => (
          <div className="font-mono text-xs text-[var(--ink-secondary)]">
            <p>{row.original.ipAddress || 'DHCP / Local'}</p>
            {row.original.deviceType === 'PRINTER' ? (
              <p className="text-[11px] text-[var(--ink-muted)]">
                {row.original.printerType ?? 'THERMAL'} {row.original.printerWidth ?? 80}mm{' '}
                {row.original.printerIpPort ? `(${row.original.printerIpPort})` : ''}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        id: 'heartbeat',
        header: 'Heartbeat',
        cell: ({ row }) => (
          <DeviceHeartbeatBadge
            isOnline={row.original.isOnline}
            lastHeartbeatAt={row.original.lastHeartbeatAt}
          />
        ),
      },
      {
        id: 'status',
        header: 'State',
        cell: ({ row }) => <StatusBadge status={row.original.isActive ? 'ACTIVE' : 'INACTIVE'} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) =>
          canManage ? (
            <div className="flex justify-end gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={heartbeatMutation.isPending}
                onClick={() => heartbeatMutation.mutate(row.original.id)}
              >
                <Activity className="size-3.5" aria-hidden="true" />
                Ping
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Edit hardware device"
                onClick={() => openEditor(row.original)}
              >
                <Pencil className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null,
      },
    ],
    [canManage, heartbeatMutation],
  );

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hardware Devices & Printers"
          description="POS terminals, KDS screens, and thermal printers."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Hardware Devices" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hardware Devices & Printers"
        description="Register billing terminals, KDS displays, captain tablets, thermal printers, and monitor heartbeats."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor()}>
              <Plus className="size-4" aria-hidden="true" />
              Register Device
            </Button>
          ) : null
        }
      />

      <DataTable
        caption="Registered outlet hardware devices"
        columns={columns}
        data={query.data ?? []}
        isLoading={query.isLoading}
        emptyTitle="No devices registered"
        emptyDescription="Add your POS terminals, KDS screens, and thermal printers to monitor online health."
      />

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit Device: ${editing.deviceCode}` : 'Register Hardware Device'}
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dev-type" className="block text-sm font-medium">
                Device Type
              </label>
              <select
                id="dev-type"
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as DeviceType)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="POS_TERMINAL">POS Terminal</option>
                <option value="KDS">Kitchen Display (KDS)</option>
                <option value="CAPTAIN_APP">Captain App</option>
                <option value="PRINTER">Thermal Printer</option>
                <option value="CASH_DRAWER">Cash Drawer</option>
              </select>
            </div>
            <div>
              <label htmlFor="dev-code" className="block text-sm font-medium">
                Device Code *
              </label>
              <Input
                id="dev-code"
                required
                value={deviceCode}
                onChange={(e) => setDeviceCode(e.target.value)}
                placeholder="POS-01"
                className="mt-1 uppercase"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dev-name" className="block text-sm font-medium">
              Device Name *
            </label>
            <Input
              id="dev-name"
              required
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Front Counter Cashier 1"
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="dev-ip" className="block text-sm font-medium">
                IP Address
              </label>
              <Input
                id="dev-ip"
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="192.168.1.45"
                className="mt-1 font-mono"
              />
            </div>
            <div>
              <label htmlFor="dev-mac" className="block text-sm font-medium">
                MAC Address
              </label>
              <Input
                id="dev-mac"
                value={macAddress}
                onChange={(e) => setMacAddress(e.target.value)}
                placeholder="AA:BB:CC:DD:EE:FF"
                className="mt-1 font-mono uppercase"
              />
            </div>
          </div>

          {deviceType === 'PRINTER' ? (
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div>
                <label htmlFor="dev-ptype" className="block text-xs font-medium">
                  Printer Type
                </label>
                <Input
                  id="dev-ptype"
                  value={printerType}
                  onChange={(e) => setPrinterType(e.target.value)}
                  placeholder="ESC/POS"
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="dev-pwidth" className="block text-xs font-medium">
                  Width (mm)
                </label>
                <Input
                  id="dev-pwidth"
                  type="number"
                  value={printerWidth}
                  onChange={(e) => setPrinterWidth(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="dev-pport" className="block text-xs font-medium">
                  IP:Port
                </label>
                <Input
                  id="dev-pport"
                  value={printerIpPort}
                  onChange={(e) => setPrinterIpPort(e.target.value)}
                  placeholder="9100"
                  className="mt-1 font-mono"
                />
              </div>
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="size-4 accent-[var(--brand-primary)]"
            />
            Device Active
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update Device' : 'Register Device'}
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
