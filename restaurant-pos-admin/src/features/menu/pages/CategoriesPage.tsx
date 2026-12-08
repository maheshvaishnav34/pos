import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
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
import type { MenuCategory } from '@/types/menu.types.js';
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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { menuApi } from '../api/menu.api.js';

function SortableCategoryRow({
  category,
  canManage,
  onEdit,
  onDelete,
}: {
  category: MenuCategory;
  canManage: boolean;
  onEdit: (cat: MenuCategory) => void;
  onDelete: (cat: MenuCategory) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: category.id,
  });

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]"
    >
      <td className="px-3 py-2.5">
        {canManage ? (
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${category.name}`}
            className="cursor-grab text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </td>
      <td className="px-3 py-2.5 font-semibold text-[var(--ink-primary)]">{category.name}</td>
      <td className="px-3 py-2.5 text-xs text-[var(--ink-muted)]">{category.description || '—'}</td>
      <td className="px-3 py-2.5 tabular-nums text-xs">{category.itemsCount ?? 0}</td>
      <td className="px-3 py-2.5">
        <StatusBadge status={category.status} />
      </td>
      <td className="px-3 py-2.5 text-right">
        {canManage ? (
          <div className="inline-flex gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Edit category"
              onClick={() => onEdit(category)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-[var(--status-danger)]"
              aria-label="Delete category"
              onClick={() => onDelete(category)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        ) : null}
      </td>
    </tr>
  );
}

export function CategoriesPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.MENU_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.menu.categories({ businessId })
      : ['menu', 'categories', 'none'],
    queryFn: () => menuApi.listCategories(businessId!, { limit: 100 }),
    enabled: Boolean(businessId),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? menuApi.updateCategory(editing.id, {
            name: name.trim(),
            description: description.trim() || undefined,
          })
        : menuApi.createCategory({
            businessId: businessId!,
            name: name.trim(),
            description: description.trim() || undefined,
          }),
    onSuccess: async () => {
      setDrawerOpen(false);
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success(editing ? 'Category updated' : 'Category created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => menuApi.deleteCategory(id, businessId!),
    onSuccess: async () => {
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Category deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedIds: string[]) => menuApi.reorderCategories(businessId!, orderedIds),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.menu.all });
      toast.success('Category order saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Menu Categories" description="Organize and reorder menu sections." />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Categories" />
      </div>
    );
  }

  const categories = query.data?.items ?? [];

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = categories.findIndex((c) => c.id === active.id);
    const newIndex = categories.findIndex((c) => c.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(categories, oldIndex, newIndex);
    reorderMutation.mutate(reordered.map((c) => c.id));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Categories"
        description="Drag to reorder categories as they appear on POS, Captain App, and QR Menus."
        actions={
          canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditing(null);
                setName('');
                setDescription('');
                setDrawerOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              Add Category
            </Button>
          ) : null
        }
      />

      <div
        tabIndex={0}
        role="region"
        aria-label="Menu categories list"
        className="overflow-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-sm"
      >
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Menu categories list</caption>
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-xs uppercase text-[var(--ink-muted)]">
            <tr>
              <th scope="col" className="w-10 px-3 py-3">
                <span className="sr-only">Drag</span>
              </th>
              <th scope="col" className="px-3 py-3">
                Category
              </th>
              <th scope="col" className="px-3 py-3">
                Description
              </th>
              <th scope="col" className="px-3 py-3">
                Items
              </th>
              <th scope="col" className="px-3 py-3">
                Status
              </th>
              <th scope="col" className="px-3 py-3 text-right">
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
                items={categories.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                {categories.map((cat) => (
                  <SortableCategoryRow
                    key={cat.id}
                    category={cat}
                    canManage={canManage}
                    onEdit={(c) => {
                      setEditing(c);
                      setName(c.name);
                      setDescription(c.description ?? '');
                      setDrawerOpen(true);
                    }}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </SortableContext>
            </DndContext>
            {categories.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[var(--ink-muted)]">
                  No menu categories yet. Create your first category (for example Starters, Main
                  Course).
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <SideDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editing ? `Edit Category: ${editing.name}` : 'Create Menu Category'}
        isBusy={saveMutation.isPending}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="cat-name" className="block text-sm font-medium">
              Category Name *
            </label>
            <Input
              id="cat-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tandoori Starters"
              className="mt-1"
            />
          </div>
          <div>
            <label htmlFor="cat-desc" className="block text-sm font-medium">
              Description
            </label>
            <Input
              id="cat-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional menu header text"
              className="mt-1"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving...' : editing ? 'Update' : 'Create'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Category?"
        description={`Remove "${deleteTarget?.name ?? ''}"?`}
        variant="destructive"
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
