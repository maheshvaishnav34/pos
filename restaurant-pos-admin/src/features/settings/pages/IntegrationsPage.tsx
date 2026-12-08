import { EmptyState } from '@/components/shared/EmptyState.js';
import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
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
import { Plug, Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { settingsApi } from '../api/settings.api.js';
import {
  EncryptedCredentialField,
  type CredentialEntry,
} from '../components/EncryptedCredentialField.js';
import { IntegrationConnectorCard } from '../components/IntegrationConnectorCard.js';
import type {
  ConnectorStatus,
  ConnectorType,
  IntegrationConnector,
  UpsertIntegrationPayload,
} from '../types/settings.types.js';

export function IntegrationsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const currentUser = useAuthStore((s) => s.user);
  const canManage = hasPermission(currentUser, PERMISSIONS.INTEGRATIONS_MANAGE);
  const queryClient = useQueryClient();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<IntegrationConnector | null>(null);
  const [connectorType, setConnectorType] = useState<ConnectorType>('PAYMENT_GATEWAY');
  const [platform, setPlatform] = useState('');
  const [status, setStatus] = useState<ConnectorStatus>('ACTIVE');
  const [credentials, setCredentials] = useState<CredentialEntry[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);

  const query = useQuery({
    queryKey: businessId
      ? queryKeys.settings.integrations(businessId)
      : ['settings', 'integrations', 'none'],
    queryFn: () => settingsApi.listIntegrations(businessId!),
    enabled: Boolean(businessId),
  });

  const openEditor = (conn?: IntegrationConnector) => {
    if (conn) {
      setEditing(conn);
      setConnectorType(conn.connectorType);
      setPlatform(conn.platform);
      setStatus(conn.status);
      setCredentials([]);
    } else {
      setEditing(null);
      setConnectorType('PAYMENT_GATEWAY');
      setPlatform('');
      setStatus('ACTIVE');
      setCredentials([{ key: 'apiKey', value: '' }]);
    }
    setDrawerOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const configEntries = credentials
        .filter((c) => c.key.trim() && c.value.trim())
        .map((c) => [c.key.trim(), c.value.trim()] as const);

      const payload: UpsertIntegrationPayload = {
        connectorType,
        platform: platform.trim(),
        status,
        ...(configEntries.length > 0 ? { config: Object.fromEntries(configEntries) } : {}),
      };
      if (editing) {
        return settingsApi.updateIntegration(businessId!, editing.id, payload);
      }
      return settingsApi.createIntegration(businessId!, payload);
    },
    onSuccess: async () => {
      setDrawerOpen(false);
      setEditing(null);
      setCredentials([]);
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success(editing ? 'Connector updated' : 'Integration connector created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const testMutation = useMutation({
    mutationFn: (connector: IntegrationConnector) => {
      setTestingId(connector.id);
      return settingsApi.testIntegration(connector.id);
    },
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings.all });
      toast.success(res.message ?? 'Connection test completed');
    },
    onError: (err) => toast.error(parseApiError(err).message),
    onSettled: () => setTestingId(null),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Integrations & Aggregators"
          description="Payment gateways, delivery partners, and messaging webhooks."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Integrations" />
      </div>
    );
  }

  const connectors = query.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Integrations & External Connectors"
        description="Configure Razorpay/Stripe, Zomato/Swiggy aggregators, accounting exports, and SMS/WhatsApp providers with AES-256 encrypted secrets."
        actions={
          canManage ? (
            <Button type="button" onClick={() => openEditor()}>
              <Plus className="size-4" aria-hidden="true" />
              Add Connector
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            />
          ))}
        </div>
      ) : connectors.length === 0 ? (
        <EmptyState
          icon={<Plug className="size-6" aria-hidden="true" />}
          title="No integration connectors configured"
          description="Connect payment gateways, food aggregators, or messaging services."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {connectors.map((conn) => (
            <IntegrationConnectorCard
              key={conn.id}
              connector={conn}
              canManage={canManage}
              isTesting={testingId === conn.id && testMutation.isPending}
              onTest={(c) => testMutation.mutate(c)}
              onConfigure={openEditor}
            />
          ))}
        </div>
      )}

      <SideDrawer
        open={drawerOpen}
        onOpenChange={(o) => {
          setDrawerOpen(o);
          if (!o) {
            setEditing(null);
            setCredentials([]);
          }
        }}
        title={editing ? `Configure ${editing.platform}` : 'Add Integration Connector'}
        size="lg"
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
              <label htmlFor="conn-type" className="block text-sm font-medium">
                Connector Category
              </label>
              <select
                id="conn-type"
                value={connectorType}
                onChange={(e) => setConnectorType(e.target.value as ConnectorType)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="PAYMENT_GATEWAY">Payment Gateway</option>
                <option value="AGGREGATOR">Delivery Aggregator</option>
                <option value="ACCOUNTING">Accounting / ERP</option>
                <option value="SMS">SMS Provider</option>
                <option value="EMAIL">Email SMTP / API</option>
                <option value="WHATSAPP">WhatsApp Business</option>
                <option value="CUSTOM">Custom Webhook</option>
              </select>
            </div>
            <div>
              <label htmlFor="conn-status" className="block text-sm font-medium">
                Connector Status
              </label>
              <select
                id="conn-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ConnectorStatus)}
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="conn-platform" className="block text-sm font-medium">
              Platform Name *
            </label>
            <Input
              id="conn-platform"
              required
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              placeholder="RAZORPAY, ZOMATO, TALLY, MSG91..."
              className="mt-1"
            />
          </div>

          <EncryptedCredentialField
            entries={credentials}
            maskedConfig={editing?.maskedConfig}
            onChange={setCredentials}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Encrypting & Saving...' : 'Save Connector'}
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
}
