import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { FieldError } from '@/components/shared/FieldError.js';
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
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, MonitorPlay, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { kitchenApi } from '../api/kitchen.api.js';
import type { KitchenStation } from '../types/kitchen.types.js';

const stationSchema = z.object({
  name: z.string().trim().min(2, 'Station name must be at least 2 characters').max(100),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{2,64}$/, 'Code must be 2–64 chars (A-Z, 0-9, _, -)'),
  sortOrder: z.number().int().min(0).max(9999),
  isActive: z.boolean(),
  itemCategoriesCsv: z.string().optional(),
});

type StationFormValues = z.infer<typeof stationSchema>;

function SortableStationRow({
  station,
  canManage,
  onEdit,
  onDelete,
}: {
  station: KitchenStation;
  canManage: boolean;
  onEdit: (s: KitchenStation) => void;
  onDelete: (s: KitchenStation) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: station.id,
  });

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-muted)]/40"
    >
      <td className="px-4 py-3">
        {canManage ? (
          <button
            type="button"
            aria-label={`Reorder ${station.name}`}
            className="cursor-grab text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </td>
      <td className="px-4 py-3 font-semibold text-[var(--ink-primary)]">{station.name}</td>
      <td className="px-4 py-3">
        <code className="rounded bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-semibold">
          {station.code}
        </code>
      </td>
      <td className="px-4 py-3 text-xs text-[var(--ink-secondary)]">
        {station.itemCategories.length > 0
          ? `${station.itemCategories.length} categories routed`
          : 'Default / All'}
      </td>
      <td className="px-4 py-3 tabular-nums text-[var(--ink-secondary)]">{station.sortOrder}</td>
      <td className="px-4 py-3">
        <StatusBadge status={station.isActive ? 'ACTIVE' : 'INACTIVE'} />
      </td>
      <td className="px-4 py-3 text-right">
        {canManage ? (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Edit ${station.name}`}
              onClick={() => onEdit(station)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Delete ${station.name}`}
              className="text-[var(--status-danger)]"
              onClick={() => onDelete(station)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </td>
    </tr>
  );
}

export function KitchenStationsPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, PERMISSIONS.KITCHEN_STATIONS_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<KitchenStation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KitchenStation | null>(null);

  const stationsQuery = useQuery({
    queryKey: outletId ? queryKeys.kitchen.stations(outletId) : ['kitchen', 'stations', 'none'],
    queryFn: () => kitchenApi.getStations(outletId!),
    enabled: Boolean(outletId),
  });

  const form = useForm<StationFormValues>({
    resolver: zodResolver(stationSchema),
    defaultValues: { name: '', code: '', sortOrder: 0, isActive: true, itemCategoriesCsv: '' },
  });

  useEffect(() => {
    if (editing) {
      form.reset({
        name: editing.name,
        code: editing.code,
        sortOrder: editing.sortOrder,
        isActive: editing.isActive,
        itemCategoriesCsv: editing.itemCategories.join(', '),
      });
    } else {
      form.reset({ name: '', code: '', sortOrder: 0, isActive: true, itemCategoriesCsv: '' });
    }
  }, [editing, form, drawerOpen]);

  const saveMutation = useMutation({
    mutationFn: async (values: StationFormValues) => {
      if (!outletId) throw new Error('Select an outlet first');
      const categoryIds = (values.itemCategoriesCsv ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const payload = {
        name: values.name,
        code: values.code,
        sortOrder: values.sortOrder,
        isActive: values.isActive,
        ...(categoryIds.length > 0 ? { itemCategories: categoryIds } : {}),
      };
      if (editing) {
        return kitchenApi.updateStation(outletId, editing.id, payload);
      }
      return kitchenApi.createStation(outletId, payload);
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.stations(outletId!) });
      toast.success(editing ? 'Kitchen station updated' : 'Kitchen station created');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => kitchenApi.deleteStation(outletId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.stations(outletId!) });
      toast.success('Kitchen station deleted');
    },
    onError: (err) => {
      toast.error(parseApiError(err).message);
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async (reordered: KitchenStation[]) => {
      await Promise.all(
        reordered.map((st, idx) => kitchenApi.updateStation(outletId!, st.id, { sortOrder: idx })),
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.kitchen.stations(outletId!) });
      toast.success('Station order updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const stations = stationsQuery.data ?? [];
    if (!over || active.id === over.id) return;
    const oldIdx = stations.findIndex((s) => s.id === active.id);
    const newIdx = stations.findIndex((s) => s.id === over.id);
    if (oldIdx < 0 || newIdx < 0) return;
    const moved = arrayMove(stations, oldIdx, newIdx);
    reorderMutation.mutate(moved);
  };

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Kitchen Stations"
          description="Configure outlet kitchen stations and menu category routing."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Kitchen Stations" />
      </div>
    );
  }

  const stations = stationsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kitchen Stations"
        description="Configure kitchen prep counters, KOT category routing, and display sequence."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" asChild>
              <Link to="/kitchen/display">
                <MonitorPlay className="size-4" aria-hidden="true" />
                Open Live KDS
              </Link>
            </Button>
            {canManage ? (
              <Button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setDrawerOpen(true);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                Add Station
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs">
        <div
          tabIndex={0}
          role="region"
          aria-label="Kitchen preparation stations"
          className="pos-table-region"
        >
          <table className="text-left text-sm">
            <caption className="sr-only">Kitchen preparation stations</caption>
            <thead className="bg-[var(--surface-muted)] text-xs font-semibold uppercase text-[var(--ink-secondary)]">
              <tr>
                <th className="w-10 px-4 py-3" scope="col">
                  Order
                </th>
                <th className="px-4 py-3" scope="col">
                  Station Name
                </th>
                <th className="px-4 py-3" scope="col">
                  Code
                </th>
                <th className="px-4 py-3" scope="col">
                  Category Routing
                </th>
                <th className="px-4 py-3" scope="col">
                  Sort
                </th>
                <th className="px-4 py-3" scope="col">
                  Status
                </th>
                <th className="px-4 py-3 text-right" scope="col">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={stations.map((s) => s.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {stations.map((station) => (
                    <SortableStationRow
                      key={station.id}
                      station={station}
                      canManage={canManage}
                      onEdit={(st) => {
                        setEditing(st);
                        setDrawerOpen(true);
                      }}
                      onDelete={setDeleteTarget}
                    />
                  ))}
                </SortableContext>
              </DndContext>
              {stations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
                    No kitchen stations configured yet for this outlet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit ${editing.name}` : 'New Kitchen Station'}
        description="Define station display name, code, and optional routed category UUIDs."
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={form.handleSubmit((vals) => saveMutation.mutate(vals))}
          className="space-y-4"
        >
          <div>
            <label htmlFor="st-name" className="block text-sm font-medium">
              Station Name *
            </label>
            <Input
              id="st-name"
              {...form.register('name')}
              placeholder="e.g. Tandoor & Grill"
              className="mt-1"
            />
            <FieldError id="st-name-err" message={form.formState.errors.name?.message} />
          </div>

          <div>
            <label htmlFor="st-code" className="block text-sm font-medium">
              Station Code *
            </label>
            <Input
              id="st-code"
              {...form.register('code')}
              placeholder="e.g. TANDOOR"
              className="mt-1 uppercase"
            />
            <FieldError id="st-code-err" message={form.formState.errors.code?.message} />
          </div>

          <div>
            <label htmlFor="st-order" className="block text-sm font-medium">
              Sort Order
            </label>
            <Input
              id="st-order"
              type="number"
              {...form.register('sortOrder', { valueAsNumber: true })}
              className="mt-1"
            />
          </div>

          <div>
            <label htmlFor="st-cats" className="block text-sm font-medium">
              Menu Category UUIDs (comma-separated, optional)
            </label>
            <Input
              id="st-cats"
              {...form.register('itemCategoriesCsv')}
              placeholder="uuid-1, uuid-2"
              className="mt-1"
            />
          </div>

          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" {...form.register('isActive')} />
            Station Active
          </label>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update Station' : 'Create Station'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete Kitchen Station?"
        description={`Remove station "${deleteTarget?.name ?? ''}"? New KOTs will fall back to default routing.`}
        variant="destructive"
        confirmLabel="Delete Station"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
