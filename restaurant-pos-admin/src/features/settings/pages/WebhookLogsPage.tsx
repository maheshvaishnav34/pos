import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { settingsApi } from '../api/settings.api.js';
import { WebhookEventLogTable } from '../components/WebhookEventLogTable.js';

export function WebhookLogsPage() {
  const { connectorId: paramConnectorId } = useParams<{ connectorId?: string }>();
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const [selectedId, setSelectedId] = useState(paramConnectorId ?? '');
  const [page, setPage] = useState(1);

  const connectorsQuery = useQuery({
    queryKey: businessId
      ? queryKeys.settings.integrations(businessId)
      : ['settings', 'integrations', 'none'],
    queryFn: () => settingsApi.listIntegrations(businessId!),
    enabled: Boolean(businessId),
  });

  useEffect(() => {
    if (paramConnectorId) {
      setSelectedId(paramConnectorId);
      return;
    }
    const first = connectorsQuery.data?.[0];
    if (!selectedId && first) {
      setSelectedId(first.id);
    }
  }, [paramConnectorId, connectorsQuery.data, selectedId]);

  const logsQuery = useQuery({
    queryKey: selectedId
      ? queryKeys.settings.webhookLogs(selectedId, page)
      : ['settings', 'webhook-logs', 'none'],
    queryFn: () => settingsApi.listWebhookLogs(selectedId, { page, limit: 25 }),
    enabled: Boolean(selectedId),
  });

  if (!businessId && !paramConnectorId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Webhook Event Logs"
          description="Inspect incoming webhook callbacks and delivery traces."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="Webhook Event Logs" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Webhook Delivery & Event Logs"
        description="Audit third-party aggregator callbacks, payment webhook payloads, and HTTP status codes."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/settings/integrations">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Connectors
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!selectedId || logsQuery.isFetching}
              onClick={() => void logsQuery.refetch()}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        }
      />

      {connectorsQuery.data?.length ? (
        <div className="max-w-sm">
          <label
            htmlFor="webhook-connector"
            className="block text-xs font-semibold uppercase text-[var(--ink-muted)]"
          >
            Connector
          </label>
          <select
            id="webhook-connector"
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setPage(1);
            }}
            className="mt-1 h-10 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            {connectorsQuery.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.platform} ({c.connectorType})
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <WebhookEventLogTable
        logs={logsQuery.data?.items ?? []}
        meta={logsQuery.data?.meta}
        isLoading={logsQuery.isLoading}
        onPageChange={setPage}
      />
    </div>
  );
}
