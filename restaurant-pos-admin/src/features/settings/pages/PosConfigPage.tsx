import { PageHeader } from '@/components/shared/PageHeader.js';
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
import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '../api/settings.api.js';
import type {
  DefaultOrderType,
  RoundingMethod,
  TaxMode,
  UpdatePosConfigurationPayload,
} from '../types/settings.types.js';

export function PosConfigPage() {
  const outletId = useTenantStore((s) => s.selectedOutletId);
  const currentUser = useAuthStore((s) => s.user);
  const canEdit = hasPermission(currentUser, PERMISSIONS.SETTINGS_MANAGE);
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: outletId ? queryKeys.settings.pos(outletId) : ['settings', 'pos', 'none'],
    queryFn: () => settingsApi.getPosConfig(outletId!),
    enabled: Boolean(outletId),
  });

  const [defaultOrderType, setDefaultOrderType] = useState<DefaultOrderType>('DINE_IN');
  const [autoConfirmOrders, setAutoConfirmOrders] = useState(false);
  const [autoSendKot, setAutoSendKot] = useState(true);
  const [kotPrintEnabled, setKotPrintEnabled] = useState(true);
  const [receiptPrintEnabled, setReceiptPrintEnabled] = useState(true);
  const [discountLimit, setDiscountLimit] = useState('25.00');
  const [voidRequiresManagerPin, setVoidRequiresManagerPin] = useState(true);
  const [taxMode, setTaxMode] = useState<TaxMode>('EXCLUSIVE');
  const [serviceChargePercent, setServiceChargePercent] = useState('0.00');
  const [roundingMethod, setRoundingMethod] = useState<RoundingMethod>('NONE');
  const [orderNumberPrefix, setOrderNumberPrefix] = useState('ORD-');
  const [invoiceNumberPrefix, setInvoiceNumberPrefix] = useState('INV-');
  const [currency, setCurrency] = useState('INR');
  const [locale, setLocale] = useState('en-IN');

  useEffect(() => {
    const cfg = query.data;
    if (!cfg) return;
    setDefaultOrderType(cfg.defaultOrderType);
    setAutoConfirmOrders(cfg.autoConfirmOrders);
    setAutoSendKot(cfg.autoSendKot);
    setKotPrintEnabled(cfg.kotPrintEnabled);
    setReceiptPrintEnabled(cfg.receiptPrintEnabled);
    setDiscountLimit(String(cfg.discountLimit ?? '0'));
    setVoidRequiresManagerPin(cfg.voidRequiresManagerPin);
    setTaxMode(cfg.taxMode);
    setServiceChargePercent(String(cfg.serviceChargePercent ?? '0'));
    setRoundingMethod(cfg.roundingMethod);
    setOrderNumberPrefix(cfg.orderNumberPrefix);
    setInvoiceNumberPrefix(cfg.invoiceNumberPrefix);
    setCurrency(cfg.currency);
    setLocale(cfg.locale);
  }, [query.data]);

  const updateMutation = useMutation({
    mutationFn: (payload: UpdatePosConfigurationPayload) =>
      settingsApi.updatePosConfig(outletId!, payload),
    onSuccess: async () => {
      if (outletId) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.settings.pos(outletId) });
      }
      toast.success('POS terminal configuration updated');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!outletId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="POS Terminal Configuration"
          description="Outlet checkout, KOT & tax defaults."
        />
        <TenantScopeRequiredNotice scope="outlet" moduleName="POS Configuration" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="POS Terminal Configuration"
        description="Configure KOT routing, tax inclusivity, service charge, rounding rules, and invoice numbering."
      />

      {query.isLoading ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 text-sm text-[var(--ink-muted)]">
          Loading POS configuration...
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate({
              defaultOrderType,
              autoConfirmOrders,
              autoSendKot,
              kotPrintEnabled,
              receiptPrintEnabled,
              discountLimit: discountLimit.trim(),
              voidRequiresManagerPin,
              taxMode,
              serviceChargePercent: serviceChargePercent.trim(),
              roundingMethod,
              orderNumberPrefix: orderNumberPrefix.trim(),
              invoiceNumberPrefix: invoiceNumberPrefix.trim(),
              currency: currency.trim().toUpperCase(),
              locale: locale.trim(),
            });
          }}
          className="space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-sm"
        >
          <fieldset disabled={!canEdit} className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="pos-order-type" className="block text-sm font-medium">
                  Default Order Type
                </label>
                <select
                  id="pos-order-type"
                  value={defaultOrderType}
                  onChange={(e) => setDefaultOrderType(e.target.value as DefaultOrderType)}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
                >
                  <option value="DINE_IN">Dine-In</option>
                  <option value="TAKEAWAY">Takeaway</option>
                  <option value="DELIVERY">Delivery</option>
                  <option value="QR_ORDER">QR Order</option>
                  <option value="PHONE_ORDER">Phone Order</option>
                </select>
              </div>

              <div>
                <label htmlFor="pos-tax-mode" className="block text-sm font-medium">
                  Tax Mode
                </label>
                <select
                  id="pos-tax-mode"
                  value={taxMode}
                  onChange={(e) => setTaxMode(e.target.value as TaxMode)}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
                >
                  <option value="EXCLUSIVE">Exclusive (added on top)</option>
                  <option value="INCLUSIVE">Inclusive (included in price)</option>
                </select>
              </div>

              <div>
                <label htmlFor="pos-rounding" className="block text-sm font-medium">
                  Bill Rounding Method
                </label>
                <select
                  id="pos-rounding"
                  value={roundingMethod}
                  onChange={(e) => setRoundingMethod(e.target.value as RoundingMethod)}
                  className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
                >
                  <option value="NONE">No Rounding</option>
                  <option value="NEAREST_5P">Nearest 0.05</option>
                  <option value="NEAREST_RUPEE">Nearest Rupee (1.00)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <div>
                <label htmlFor="pos-discount-limit" className="block text-sm font-medium">
                  Max Discount Limit (%)
                </label>
                <Input
                  id="pos-discount-limit"
                  value={discountLimit}
                  onChange={(e) => setDiscountLimit(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pos-service-charge" className="block text-sm font-medium">
                  Service Charge (%)
                </label>
                <Input
                  id="pos-service-charge"
                  value={serviceChargePercent}
                  onChange={(e) => setServiceChargePercent(e.target.value)}
                  className="mt-1 tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="pos-order-prefix" className="block text-sm font-medium">
                  Order Number Prefix
                </label>
                <Input
                  id="pos-order-prefix"
                  value={orderNumberPrefix}
                  onChange={(e) => setOrderNumberPrefix(e.target.value)}
                  className="mt-1 font-mono"
                />
              </div>
              <div>
                <label htmlFor="pos-invoice-prefix" className="block text-sm font-medium">
                  Invoice Number Prefix
                </label>
                <Input
                  id="pos-invoice-prefix"
                  value={invoiceNumberPrefix}
                  onChange={(e) => setInvoiceNumberPrefix(e.target.value)}
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="pos-currency" className="block text-sm font-medium">
                  Currency ISO Code
                </label>
                <Input
                  id="pos-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 uppercase"
                  maxLength={3}
                />
              </div>
              <div>
                <label htmlFor="pos-locale" className="block text-sm font-medium">
                  Display Locale
                </label>
                <Input
                  id="pos-locale"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value)}
                  placeholder="en-IN"
                  className="mt-1"
                />
              </div>
            </div>

            <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 md:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={autoConfirmOrders}
                  onChange={(e) => setAutoConfirmOrders(e.target.checked)}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Auto-confirm incoming captain / QR orders
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={autoSendKot}
                  onChange={(e) => setAutoSendKot(e.target.checked)}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Auto-dispatch KOT to KDS on order confirm
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={kotPrintEnabled}
                  onChange={(e) => setKotPrintEnabled(e.target.checked)}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Enable kitchen thermal KOT printing
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={receiptPrintEnabled}
                  onChange={(e) => setReceiptPrintEnabled(e.target.checked)}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Print customer receipt on bill settlement
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={voidRequiresManagerPin}
                  onChange={(e) => setVoidRequiresManagerPin(e.target.checked)}
                  className="size-4 accent-[var(--brand-primary)]"
                />
                Require Manager PIN approval for voids & refunds
              </label>
            </div>
          </fieldset>

          {canEdit ? (
            <div className="flex justify-end">
              <Button type="submit" disabled={updateMutation.isPending}>
                <Save className="size-4" aria-hidden="true" />
                {updateMutation.isPending ? 'Saving...' : 'Save POS Configuration'}
              </Button>
            </div>
          ) : null}
        </form>
      )}
    </div>
  );
}
