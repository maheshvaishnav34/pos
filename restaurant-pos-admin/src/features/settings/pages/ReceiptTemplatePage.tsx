import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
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
import { Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '../api/settings.api.js';
import { ReceiptPreview } from '../components/ReceiptPreview.js';
import type { ReceiptTemplate, UpsertReceiptTemplatePayload } from '../types/settings.types.js';

const EMPTY_FORM: UpsertReceiptTemplatePayload = {
  templateName: 'Standard 80mm Thermal',
  headerLine1: '',
  headerLine2: '',
  headerLine3: '',
  footerLine1: 'Thank you for dining with us!',
  footerLine2: 'Visit again soon',
  showGstin: true,
  showLoyaltyBalance: true,
  showFeedbackQr: true,
  showOrderNumber: true,
  logoUrl: '',
  thermoPrinterWidth: 80,
  isDefault: true,
};

export function ReceiptTemplatePage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canEdit = hasPermission(currentUser, PERMISSIONS.SETTINGS_MANAGE);
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | 'new'>('new');
  const [form, setForm] = useState<UpsertReceiptTemplatePayload>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<ReceiptTemplate | null>(null);

  const query = useQuery({
    queryKey: outletId
      ? queryKeys.settings.receiptTemplates(outletId)
      : ['settings', 'receipt', 'none'],
    queryFn: () => settingsApi.listReceiptTemplates(outletId!),
    enabled: Boolean(outletId),
  });

  useEffect(() => {
    const items = query.data;
    if (!items || items.length === 0) return;
    if (selectedId === 'new') {
      const first = items.find((t) => t.isDefault) ?? items[0];
      if (first) {
        setSelectedId(first.id);
      }
    }
  }, [query.data, selectedId]);

  useEffect(() => {
    if (selectedId === 'new') {
      setForm(EMPTY_FORM);
      return;
    }
    const found = query.data?.find((t) => t.id === selectedId);
    if (found) {
      setForm({
        templateName: found.templateName,
        headerLine1: found.headerLine1 ?? '',
        headerLine2: found.headerLine2 ?? '',
        headerLine3: found.headerLine3 ?? '',
        footerLine1: found.footerLine1 ?? '',
        footerLine2: found.footerLine2 ?? '',
        showGstin: found.showGstin,
        showLoyaltyBalance: found.showLoyaltyBalance,
        showFeedbackQr: found.showFeedbackQr,
        showOrderNumber: found.showOrderNumber,
        logoUrl: found.logoUrl ?? '',
        thermoPrinterWidth: found.thermoPrinterWidth ?? 80,
        isDefault: found.isDefault,
      });
    }
  }, [selectedId, query.data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const cleaned: UpsertReceiptTemplatePayload = {
        ...form,
        templateName: form.templateName.trim(),
        headerLine1: form.headerLine1?.trim() || undefined,
        headerLine2: form.headerLine2?.trim() || undefined,
        headerLine3: form.headerLine3?.trim() || undefined,
        footerLine1: form.footerLine1?.trim() || undefined,
        footerLine2: form.footerLine2?.trim() || undefined,
        logoUrl: form.logoUrl?.trim() || undefined,
      };
      if (selectedId === 'new') {
        return settingsApi.createReceiptTemplate(outletId!, cleaned);
      }
      return settingsApi.updateReceiptTemplate(outletId!, selectedId, cleaned);
    },
    onSuccess: async (saved) => {
      if (outletId) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.settings.receiptTemplates(outletId),
        });
      }
      setSelectedId(saved.id);
      toast.success('Receipt template saved');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => settingsApi.deleteReceiptTemplate(outletId!, id),
    onSuccess: async () => {
      setDeleteTarget(null);
      setSelectedId('new');
      if (outletId) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.settings.receiptTemplates(outletId),
        });
      }
      toast.success('Receipt template deleted');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Receipt Templates"
          description="Customize thermal print header, GSTIN & QR."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="Receipt Templates" />
      </div>
    );
  }

  const templates = query.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receipt Templates & Thermal Builder"
        description="Configure 58mm/80mm thermal bill headers, GSTIN visibility, loyalty balances, and feedback QR."
        actions={
          canEdit ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSelectedId('new');
                setForm({ ...EMPTY_FORM, templateName: `Template #${templates.length + 1}` });
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              New Template
            </Button>
          ) : null
        }
      />

      {templates.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {templates.map((tpl) => {
            const active = selectedId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedId(tpl.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)]/10 text-[var(--brand-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span>{tpl.templateName}</span>
                {tpl.isDefault ? <StatusBadge status="ACTIVE" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.9fr]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-sm"
        >
          <fieldset disabled={!canEdit} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="tpl-name" className="block text-sm font-medium">
                  Template Name *
                </label>
                <Input
                  id="tpl-name"
                  required
                  value={form.templateName}
                  onChange={(e) => setForm((p) => ({ ...p, templateName: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="tpl-width" className="block text-sm font-medium">
                  Paper Width (mm)
                </label>
                <Input
                  id="tpl-width"
                  type="number"
                  min={40}
                  max={120}
                  value={form.thermoPrinterWidth ?? 80}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, thermoPrinterWidth: Number(e.target.value) || 80 }))
                  }
                  className="mt-1 tabular-nums"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <label htmlFor="tpl-h1" className="block text-sm font-medium">
                  Header Line 1
                </label>
                <Input
                  id="tpl-h1"
                  value={form.headerLine1 ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, headerLine1: e.target.value }))}
                  placeholder="Business / Outlet Name"
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="tpl-h2" className="block text-sm font-medium">
                  Header Line 2
                </label>
                <Input
                  id="tpl-h2"
                  value={form.headerLine2 ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, headerLine2: e.target.value }))}
                  placeholder="Street Address"
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="tpl-h3" className="block text-sm font-medium">
                  Header Line 3
                </label>
                <Input
                  id="tpl-h3"
                  value={form.headerLine3 ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, headerLine3: e.target.value }))}
                  placeholder="Phone / FSSAI"
                  className="mt-1"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label htmlFor="tpl-f1" className="block text-sm font-medium">
                  Footer Line 1
                </label>
                <Input
                  id="tpl-f1"
                  value={form.footerLine1 ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, footerLine1: e.target.value }))}
                  className="mt-1"
                />
              </div>
              <div>
                <label htmlFor="tpl-f2" className="block text-sm font-medium">
                  Footer Line 2
                </label>
                <Input
                  id="tpl-f2"
                  value={form.footerLine2 ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, footerLine2: e.target.value }))}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tpl-logo" className="block text-sm font-medium">
                Monochrome Receipt Logo URL
              </label>
              <Input
                id="tpl-logo"
                value={form.logoUrl ?? ''}
                onChange={(e) => setForm((p) => ({ ...p, logoUrl: e.target.value }))}
                placeholder="https://cdn.example.com/logo-thermal.png"
                className="mt-1"
              />
            </div>

            <div className="grid gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 md:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.showGstin)}
                  onChange={(e) => setForm((p) => ({ ...p, showGstin: e.target.checked }))}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Show Outlet GSTIN
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.showOrderNumber)}
                  onChange={(e) => setForm((p) => ({ ...p, showOrderNumber: e.target.checked }))}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Show Order Number & Table
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.showLoyaltyBalance)}
                  onChange={(e) => setForm((p) => ({ ...p, showLoyaltyBalance: e.target.checked }))}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Show Loyalty Balance
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={Boolean(form.showFeedbackQr)}
                  onChange={(e) => setForm((p) => ({ ...p, showFeedbackQr: e.target.checked }))}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Print Feedback QR Code
              </label>
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(form.isDefault)}
                  onChange={(e) => setForm((p) => ({ ...p, isDefault: e.target.checked }))}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Set as Default Receipt Template for this Outlet
              </label>
            </div>
          </fieldset>

          {canEdit ? (
            <div className="flex items-center justify-between gap-2 pt-2">
              {selectedId !== 'new' ? (
                <Button
                  type="button"
                  variant="outline"
                  className="text-[var(--status-danger)]"
                  onClick={() => {
                    const found = templates.find((t) => t.id === selectedId);
                    if (found) setDeleteTarget(found);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete
                </Button>
              ) : (
                <div />
              )}

              <Button type="submit" disabled={saveMutation.isPending}>
                <Save className="size-4" aria-hidden="true" />
                {saveMutation.isPending ? 'Saving...' : 'Save Template'}
              </Button>
            </div>
          ) : null}
        </form>

        <ReceiptPreview template={form} />
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Receipt Template?"
        description={`Remove "${deleteTarget?.templateName ?? ''}" permanently?`}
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
