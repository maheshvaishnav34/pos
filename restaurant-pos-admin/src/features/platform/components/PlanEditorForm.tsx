import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { useEffect, useState } from 'react';
import type {
  PlatformSubscriptionPlan,
  UpsertSubscriptionPlanPayload,
} from '../types/platform.types.js';

export function PlanEditorForm({
  initialPlan,
  isPending,
  onSubmit,
  onCancel,
}: {
  initialPlan?: PlatformSubscriptionPlan | null;
  isPending: boolean;
  onSubmit: (payload: UpsertSubscriptionPlanPayload) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialPlan?.name ?? '');
  const [code, setCode] = useState(initialPlan?.code ?? '');
  const [description, setDescription] = useState(initialPlan?.description ?? '');
  const [maxOutlets, setMaxOutlets] = useState(String(initialPlan?.maxOutlets ?? 5));
  const [maxUsers, setMaxUsers] = useState(String(initialPlan?.maxUsers ?? 25));
  const [monthlyPrice, setMonthlyPrice] = useState(String(initialPlan?.monthlyPrice ?? '1999.00'));
  const [annualPrice, setAnnualPrice] = useState(String(initialPlan?.annualPrice ?? '19990.00'));
  const [featuresJson, setFeaturesJson] = useState(
    JSON.stringify(
      initialPlan?.features ?? { kds: true, inventory: true, crm: true, consolidated: true },
      null,
      2,
    ),
  );
  const [isActive, setIsActive] = useState(initialPlan?.isActive ?? true);
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    setName(initialPlan?.name ?? '');
    setCode(initialPlan?.code ?? '');
    setDescription(initialPlan?.description ?? '');
    setMaxOutlets(String(initialPlan?.maxOutlets ?? 5));
    setMaxUsers(String(initialPlan?.maxUsers ?? 25));
    setMonthlyPrice(String(initialPlan?.monthlyPrice ?? '1999.00'));
    setAnnualPrice(String(initialPlan?.annualPrice ?? '19990.00'));
    setFeaturesJson(
      JSON.stringify(
        initialPlan?.features ?? { kds: true, inventory: true, crm: true, consolidated: true },
        null,
        2,
      ),
    );
    setIsActive(initialPlan?.isActive ?? true);
    setJsonError(null);
  }, [initialPlan]);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const parsedFeatures = JSON.parse(featuresJson || '{}') as Record<string, unknown>;
          setJsonError(null);
          onSubmit({
            name: name.trim(),
            code: code.trim().toUpperCase(),
            description: description.trim() || undefined,
            maxOutlets: Math.max(1, Number(maxOutlets) || 1),
            maxUsers: Math.max(1, Number(maxUsers) || 1),
            monthlyPrice: monthlyPrice.trim(),
            annualPrice: annualPrice.trim(),
            features: parsedFeatures,
            isActive,
          });
        } catch {
          setJsonError('Features must be valid JSON (for example {"kds": true})');
        }
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="plan-name" className="block text-sm font-medium">
            Plan Name *
          </label>
          <Input
            id="plan-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Growth Multi-Outlet"
            className="mt-1"
          />
        </div>
        <div>
          <label htmlFor="plan-code" className="block text-sm font-medium">
            Plan Code *
          </label>
          <Input
            id="plan-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="GROWTH_PRO"
            className="mt-1 uppercase"
          />
        </div>
      </div>

      <div>
        <label htmlFor="plan-desc" className="block text-sm font-medium">
          Description
        </label>
        <Input
          id="plan-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Up to 5 outlets with full inventory & CRM"
          className="mt-1"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="plan-outlets" className="block text-sm font-medium">
            Max Outlets
          </label>
          <Input
            id="plan-outlets"
            type="number"
            min={1}
            value={maxOutlets}
            onChange={(e) => setMaxOutlets(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="plan-users" className="block text-sm font-medium">
            Max Users
          </label>
          <Input
            id="plan-users"
            type="number"
            min={1}
            value={maxUsers}
            onChange={(e) => setMaxUsers(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="plan-monthly" className="block text-sm font-medium">
            Monthly Price (INR)
          </label>
          <Input
            id="plan-monthly"
            value={monthlyPrice}
            onChange={(e) => setMonthlyPrice(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
        <div>
          <label htmlFor="plan-annual" className="block text-sm font-medium">
            Annual Price (INR)
          </label>
          <Input
            id="plan-annual"
            value={annualPrice}
            onChange={(e) => setAnnualPrice(e.target.value)}
            className="mt-1 tabular-nums"
          />
        </div>
      </div>

      <div>
        <label htmlFor="plan-features" className="block text-sm font-medium">
          Feature Entitlements (JSON)
        </label>
        <textarea
          id="plan-features"
          rows={5}
          value={featuresJson}
          onChange={(e) => setFeaturesJson(e.target.value)}
          className="mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-2.5 font-mono text-xs"
        />
        {jsonError ? <p className="mt-1 text-xs text-[var(--status-danger)]">{jsonError}</p> : null}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
          className="size-4 accent-[var(--brand-primary)]"
        />
        Plan Active for Tenant Assignment
      </label>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? 'Saving...' : initialPlan ? 'Update Plan' : 'Create Plan'}
        </Button>
      </div>
    </form>
  );
}
