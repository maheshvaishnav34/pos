import { DataTable } from '@/components/shared/DataTable.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { outletsApi } from '@/features/outlets/api/outlets.api.js';
import { apiGet, apiPatch, apiPost } from '@/lib/api-client.js';
import { parseApiError } from '@/lib/api-error.js';
import { formatInTimezone } from '@/lib/date.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Check, PackageCheck, Plus, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ingredientsApi } from '../api/ingredients.api.js';

interface StockRequestRecord {
  id: string;
  requestNumber: string;
  status: string;
  requestingOutlet?: { id: string; name: string; code: string };
  supplyingOutlet?: { id: string; name: string; code: string };
  items: Array<{ id: string; requestedQty: string; ingredient?: { name: string } }>;
  createdAt: string;
}

interface SubRecipeRecord {
  id: string;
  name: string;
  code: string;
  yieldQty: string;
  yieldUnit: string;
  prepLossPercent: string;
  standardCost: string;
}

interface StockBatchRecord {
  id: string;
  batchNumber: string;
  remainingQty: string;
  receivedQty: string;
  unitCost: string;
  expiryDate: string | null;
  receivedAt: string;
  ingredient?: { name: string; unit: string };
}

export function CentralKitchenPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'requests' | 'subrecipes' | 'batches'>('requests');
  const [reqOpen, setReqOpen] = useState(false);
  const [supplyingOutletId, setSupplyingOutletId] = useState('');
  const [ingredientId, setIngredientId] = useState('');
  const [requestedQty, setRequestedQty] = useState('10');

  const [subOpen, setSubOpen] = useState(false);
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subYieldQty, setSubYieldQty] = useState('5');
  const [subIngId, setSubIngId] = useState('');
  const [subIngQty, setSubIngQty] = useState('2');

  const requestsQuery = useQuery({
    queryKey: outletId
      ? queryKeys.centralKitchen.requests(outletId, {})
      : ['central-kitchen', 'requests'],
    queryFn: () => apiGet<StockRequestRecord[]>(`/outlets/${outletId}/stock-requests`),
    enabled: Boolean(outletId && tab === 'requests'),
  });

  const subRecipesQuery = useQuery({
    queryKey: businessId
      ? queryKeys.centralKitchen.subRecipes(businessId)
      : ['central-kitchen', 'sub-recipes'],
    queryFn: () => apiGet<SubRecipeRecord[]>(`/businesses/${businessId}/sub-recipes`),
    enabled: Boolean(businessId && tab === 'subrecipes'),
  });

  const batchesQuery = useQuery({
    queryKey: outletId
      ? queryKeys.centralKitchen.batches(outletId)
      : ['central-kitchen', 'batches'],
    queryFn: () => apiGet<StockBatchRecord[]>(`/outlets/${outletId}/stock-batches`),
    enabled: Boolean(outletId && tab === 'batches'),
  });

  const outletsQuery = useQuery({
    queryKey: businessId ? queryKeys.outlets.list({ businessId, limit: 100 }) : ['outlets'],
    queryFn: () => outletsApi.list({ businessId: businessId!, limit: 100 }),
    enabled: Boolean(businessId && reqOpen),
  });

  const ingredientsQuery = useQuery({
    queryKey: businessId ? queryKeys.inventory.ingredients(businessId, { limit: 100 }) : ['ing'],
    queryFn: () => ingredientsApi.listIngredients(businessId!, { limit: 100 }),
    enabled: Boolean(businessId && (reqOpen || subOpen)),
  });

  const createReqMutation = useMutation({
    mutationFn: () =>
      apiPost(`/outlets/${outletId}/stock-requests`, {
        supplyingOutletId,
        items: [{ ingredientId, requestedQty }],
      }),
    onSuccess: async () => {
      setReqOpen(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.centralKitchen.all });
      toast.success('Central kitchen stock request submitted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const transitionReqMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'dispatch' | 'receive' }) =>
      apiPatch(`/stock-requests/${id}/${action}`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.centralKitchen.all });
      toast.success('Stock request updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createSubMutation = useMutation({
    mutationFn: () =>
      apiPost(`/businesses/${businessId}/sub-recipes`, {
        name: subName.trim(),
        code: subCode.trim().toUpperCase(),
        yieldQty: subYieldQty,
        ingredients: [{ ingredientId: subIngId, quantity: subIngQty }],
      }),
    onSuccess: async () => {
      setSubOpen(false);
      setSubName('');
      setSubCode('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.centralKitchen.all });
      toast.success('Sub-recipe created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const reqColumns: ColumnDef<StockRequestRecord, unknown>[] = useMemo(
    () => [
      {
        id: 'number',
        header: 'Request #',
        cell: ({ row }) => (
          <div>
            <p className="font-mono font-bold">{row.original.requestNumber}</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {row.original.requestingOutlet?.name} ← {row.original.supplyingOutlet?.name}
            </p>
          </div>
        ),
      },
      {
        id: 'items',
        header: 'Items',
        cell: ({ row }) => (
          <span className="text-xs">{row.original.items.length} ingredient(s)</span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end gap-1">
            {row.original.status === 'SUBMITTED' ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  transitionReqMutation.mutate({ id: row.original.id, action: 'approve' })
                }
              >
                <Check className="size-3.5" aria-hidden="true" />
                Approve
              </Button>
            ) : null}
            {row.original.status === 'APPROVED' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  transitionReqMutation.mutate({ id: row.original.id, action: 'dispatch' })
                }
              >
                <Truck className="size-3.5" aria-hidden="true" />
                Dispatch
              </Button>
            ) : null}
            {row.original.status === 'DISPATCHED' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  transitionReqMutation.mutate({ id: row.original.id, action: 'receive' })
                }
              >
                <PackageCheck className="size-3.5" aria-hidden="true" />
                Receive
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [transitionReqMutation],
  );

  if (!outletId || !businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Central Kitchen, Sub-Recipes & FIFO"
          description="Outlet requests, semi-finished recipes & batches."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Central Kitchen" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central Kitchen, Sub-Recipes & FIFO Batches"
        description="Coordinate outlet-to-central-kitchen stock transfers, multi-stage sub-recipes, and FIFO batch expiry."
        actions={
          tab === 'requests' ? (
            <Button type="button" onClick={() => setReqOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Request Stock
            </Button>
          ) : tab === 'subrecipes' ? (
            <Button type="button" onClick={() => setSubOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Sub-Recipe
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={tab === 'requests' ? 'default' : 'outline'}
          onClick={() => setTab('requests')}
        >
          Central Kitchen Requests
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'subrecipes' ? 'default' : 'outline'}
          onClick={() => setTab('subrecipes')}
        >
          Multi-Stage Sub-Recipes
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'batches' ? 'default' : 'outline'}
          onClick={() => setTab('batches')}
        >
          FIFO Stock Batches
        </Button>
      </div>

      {tab === 'requests' ? (
        <DataTable
          caption="Central kitchen stock requests"
          columns={reqColumns}
          data={requestsQuery.data ?? []}
          isLoading={requestsQuery.isLoading}
        />
      ) : tab === 'subrecipes' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(subRecipesQuery.data ?? []).map((sr) => (
            <div
              key={sr.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <p className="font-mono text-xs text-[var(--brand-primary)]">{sr.code}</p>
              <h3 className="font-bold text-[var(--ink-primary)]">{sr.name}</h3>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Yield: {sr.yieldQty} {sr.yieldUnit} • Prep Loss: {sr.prepLossPercent}%
              </p>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(batchesQuery.data ?? []).map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 text-xs shadow-sm"
            >
              <p className="font-mono font-bold text-[var(--ink-primary)]">{b.batchNumber}</p>
              <p className="font-semibold">{b.ingredient?.name}</p>
              <p className="mt-1 text-[var(--ink-muted)]">
                Remaining: {b.remainingQty} / {b.receivedQty} {b.ingredient?.unit}
              </p>
              <p className="text-[var(--ink-muted)]">
                Expiry: {b.expiryDate ? formatInTimezone(b.expiryDate) : 'No expiry'}
              </p>
            </div>
          ))}
        </div>
      )}

      <SideDrawer
        open={reqOpen}
        onOpenChange={setReqOpen}
        title="Request Stock from Central Kitchen"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createReqMutation.mutate();
          }}
          className="space-y-4"
        >
          <select
            required
            value={supplyingOutletId}
            onChange={(e) => setSupplyingOutletId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="">Select supplying Central Kitchen / Outlet...</option>
            {(outletsQuery.data?.items ?? [])
              .filter((o) => o.id !== outletId)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.outletName} ({o.outletCode})
                </option>
              ))}
          </select>
          <select
            required
            value={ingredientId}
            onChange={(e) => setIngredientId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="">Select raw material...</option>
            {(ingredientsQuery.data?.items ?? []).map((ing) => (
              <option key={ing.id} value={ing.id}>
                {ing.name} ({ing.unit})
              </option>
            ))}
          </select>
          <Input
            required
            value={requestedQty}
            onChange={(e) => setRequestedQty(e.target.value)}
            placeholder="Quantity"
            className="tabular-nums"
          />
          <Button type="submit" disabled={createReqMutation.isPending}>
            Submit Stock Request
          </Button>
        </form>
      </SideDrawer>

      <SideDrawer open={subOpen} onOpenChange={setSubOpen} title="Create Multi-Stage Sub-Recipe">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSubMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            placeholder="Makhani Base Gravy"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              required
              value={subCode}
              onChange={(e) => setSubCode(e.target.value)}
              placeholder="SUB-MAKHANI"
              className="uppercase"
            />
            <Input
              required
              value={subYieldQty}
              onChange={(e) => setSubYieldQty(e.target.value)}
              placeholder="Yield Qty (5)"
              className="tabular-nums"
            />
          </div>
          <select
            required
            value={subIngId}
            onChange={(e) => setSubIngId(e.target.value)}
            className="h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="">Select base ingredient...</option>
            {(ingredientsQuery.data?.items ?? []).map((ing) => (
              <option key={ing.id} value={ing.id}>
                {ing.name} ({ing.unit})
              </option>
            ))}
          </select>
          <Input
            required
            value={subIngQty}
            onChange={(e) => setSubIngQty(e.target.value)}
            placeholder="Ingredient Qty"
            className="tabular-nums"
          />
          <Button type="submit" disabled={createSubMutation.isPending}>
            Create Sub-Recipe
          </Button>
        </form>
      </SideDrawer>
    </div>
  );
}
