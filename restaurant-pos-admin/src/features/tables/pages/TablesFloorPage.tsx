import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { PERMISSIONS } from '@/config/permissions.js';
import { ordersApi } from '@/features/orders/api/orders.api.js';
import { parseApiError } from '@/lib/api-error.js';
import { hasPermission } from '@/lib/permissions.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useAuthStore } from '@/stores/auth.store.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Map as MapIcon, Plus, QrCode, Users } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { tablesApi, type TableRecord, type TableStatus } from '../api/tables.api.js';
import { FloorCanvasView } from '../components/FloorCanvasView.js';

export function TablesFloorPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.TABLES_MANAGE);
  const queryClient = useQueryClient();

  const [activeSectionId, setActiveSectionId] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'grid' | 'canvas'>('grid');
  const [sectionDrawer, setSectionDrawer] = useState(false);
  const [secName, setSecName] = useState('');
  const [secCode, setSecCode] = useState('');

  const [tableDrawer, setTableDrawer] = useState(false);
  const [tSectionId, setTSectionId] = useState('');
  const [tNumber, setTNumber] = useState('');
  const [tCap, setTCap] = useState('4');

  const [qrTable, setQrTable] = useState<{
    tableNumber: string;
    qrUrl: string;
    qrPath: string;
  } | null>(null);

  const sectionsQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.sections(outletId) : ['tables', 'sections'],
    queryFn: () => tablesApi.listSections(outletId!),
    enabled: Boolean(outletId),
  });

  const tablesQuery = useQuery({
    queryKey: outletId ? queryKeys.tables.list(outletId) : ['tables', 'list'],
    queryFn: () => tablesApi.listTables(outletId!),
    enabled: Boolean(outletId),
  });

  const activeOrdersQuery = useQuery({
    queryKey: outletId ? queryKeys.orders.list(outletId, { limit: 100 }) : ['orders', 'floor'],
    queryFn: () => ordersApi.listOrders(outletId!, { limit: 100 }),
    enabled: Boolean(outletId),
  });

  const createSectionMutation = useMutation({
    mutationFn: () =>
      tablesApi.createSection(outletId!, {
        name: secName.trim(),
        code: secCode.trim().toUpperCase(),
      }),
    onSuccess: async () => {
      setSectionDrawer(false);
      setSecName('');
      setSecCode('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success('Floor section created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createTableMutation = useMutation({
    mutationFn: () =>
      tablesApi.createTable(outletId!, {
        sectionId: tSectionId,
        tableNumber: tNumber.trim().toUpperCase(),
        capacity: Math.max(1, Number(tCap) || 4),
      }),
    onSuccess: async () => {
      setTableDrawer(false);
      setTNumber('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success('Table created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const statusMutation = useMutation({
    mutationFn: ({ tableId, status }: { tableId: string; status: TableStatus }) =>
      tablesApi.updateTableStatus(outletId!, tableId, status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.tables.all });
      toast.success('Table status updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const handleOpenQr = async (table: TableRecord) => {
    try {
      const payload = await tablesApi.getTableQrPayload(outletId!, table.id);
      setQrTable({
        tableNumber: payload.tableNumber,
        qrUrl: payload.qrUrl,
        qrPath: payload.qrPath,
      });
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Tables & Floor Plan"
          description="Sections, table occupancy & QR codes."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Tables & Floor Plan" />
      </div>
    );
  }

  const sections = sectionsQuery.data ?? [];
  const tables = (tablesQuery.data ?? []).filter(
    (t) => activeSectionId === 'ALL' || t.sectionId === activeSectionId,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tables & Floor Plan"
        description="Monitor live table occupancy, manage floor sections, and generate table QR ordering codes."
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setSectionDrawer(true)}>
                <Plus className="size-4" aria-hidden="true" />
                Add Section
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setTSectionId(sections[0]?.id ?? '');
                  setTableDrawer(true);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add Table
              </Button>
            </div>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={activeSectionId === 'ALL' ? 'default' : 'outline'}
            onClick={() => setActiveSectionId('ALL')}
          >
            All Sections ({tablesQuery.data?.length ?? 0})
          </Button>
          {sections.map((sec) => (
            <Button
              key={sec.id}
              type="button"
              size="sm"
              variant={activeSectionId === sec.id ? 'default' : 'outline'}
              onClick={() => setActiveSectionId(sec.id)}
            >
              {sec.name}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1">
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'grid' ? 'default' : 'ghost'}
            onClick={() => setViewMode('grid')}
          >
            <LayoutGrid className="size-3.5" aria-hidden="true" />
            Grid
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'canvas' ? 'default' : 'ghost'}
            onClick={() => setViewMode('canvas')}
          >
            <MapIcon className="size-3.5" aria-hidden="true" />
            Floor Canvas
          </Button>
        </div>
      </div>

      {viewMode === 'canvas' ? (
        <FloorCanvasView
          outletId={outletId}
          tables={tables}
          activeOrders={activeOrdersQuery.data?.items ?? []}
          canManage={canManage}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {tables.map((t) => (
            <div
              key={t.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-[var(--ink-primary)]">{t.tableNumber}</h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {t.section?.name ?? 'Main Floor'}
                    </p>
                  </div>
                  <StatusBadge status={t.status} />
                </div>

                <p className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--ink-secondary)]">
                  <Users className="size-3.5" aria-hidden="true" />
                  {t.capacity} seats
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <select
                  value={t.status}
                  onChange={(e) =>
                    statusMutation.mutate({ tableId: t.id, status: e.target.value as TableStatus })
                  }
                  aria-label={`Change status for ${t.tableNumber}`}
                  className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-card)] px-2 text-xs"
                >
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="OCCUPIED">OCCUPIED</option>
                  <option value="RESERVED">RESERVED</option>
                  <option value="CLEANING">CLEANING</option>
                </select>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleOpenQr(t)}
                >
                  <QrCode className="size-3.5" aria-hidden="true" />
                  QR
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SideDrawer open={sectionDrawer} onOpenChange={setSectionDrawer} title="Add Floor Section">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSectionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="sec-name" className="block text-sm font-medium">
              Section Name *
            </label>
            <Input
              id="sec-name"
              required
              value={secName}
              onChange={(e) => setSecName(e.target.value)}
              placeholder="AC Dining Hall / Rooftop"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="sec-code" className="block text-sm font-medium">
              Section Code *
            </label>
            <Input
              id="sec-code"
              required
              value={secCode}
              onChange={(e) => setSecCode(e.target.value)}
              placeholder="AC_HALL"
              className="mt-1 uppercase"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setSectionDrawer(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createSectionMutation.isPending}>
              Create Section
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer open={tableDrawer} onOpenChange={setTableDrawer} title="Add Dining Table">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTableMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="tb-sec" className="block text-sm font-medium">
              Floor Section *
            </label>
            <select
              id="tb-sec"
              required
              value={tSectionId}
              onChange={(e) => setTSectionId(e.target.value)}
              className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="">Select section...</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tb-num" className="block text-sm font-medium">
                Table Number *
              </label>
              <Input
                id="tb-num"
                required
                value={tNumber}
                onChange={(e) => setTNumber(e.target.value)}
                placeholder="T-01"
                className="mt-1 uppercase"
              />
            </div>
            <div>
              <label htmlFor="tb-cap" className="block text-sm font-medium">
                Capacity *
              </label>
              <Input
                id="tb-cap"
                type="number"
                min={1}
                value={tCap}
                onChange={(e) => setTCap(e.target.value)}
                className="mt-1 tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setTableDrawer(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createTableMutation.isPending}>
              Create Table
            </Button>
          </div>
        </form>
      </SideDrawer>

      <SideDrawer
        open={Boolean(qrTable)}
        onOpenChange={(o) => !o && setQrTable(null)}
        title={`Scan-to-Order QR: ${qrTable?.tableNumber ?? ''}`}
      >
        {qrTable ? (
          <div className="flex flex-col items-center space-y-4 py-4">
            <div className="rounded-2xl border bg-white p-4">
              <QRCodeSVG value={qrTable.qrUrl} size={200} />
            </div>
            <p className="break-all text-center font-mono text-xs text-[var(--ink-muted)]">
              {qrTable.qrUrl}
            </p>
            <Button asChild>
              <Link to={qrTable.qrPath}>Open Guest QR Menu Preview</Link>
            </Button>
          </div>
        ) : null}
      </SideDrawer>
    </div>
  );
}
