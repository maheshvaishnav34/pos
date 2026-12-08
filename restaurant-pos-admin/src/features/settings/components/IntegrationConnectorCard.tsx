import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { formatInTimezone } from '@/lib/date.js';
import { Activity, FileCode2, KeyRound, Settings2 } from 'lucide-react';
import { Link } from 'react-router';
import type { IntegrationConnector } from '../types/settings.types.js';

export function IntegrationConnectorCard({
  connector,
  canManage,
  isTesting,
  onTest,
  onConfigure,
}: {
  connector: IntegrationConnector;
  canManage: boolean;
  isTesting: boolean;
  onTest: (connector: IntegrationConnector) => void;
  onConfigure: (connector: IntegrationConnector) => void;
}) {
  const maskedEntries = Object.entries(connector.maskedConfig ?? {});

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--brand-primary)]">
              {connector.connectorType.replace(/_/g, ' ')}
            </span>
            <h3 className="text-base font-bold text-[var(--ink-primary)]">{connector.platform}</h3>
          </div>
          <StatusBadge status={connector.status} />
        </div>

        <div className="rounded-xl bg-[var(--surface-subtle)] p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)]">
              <KeyRound className="size-3.5" aria-hidden="true" />
              Credentials
            </span>
            <span>{connector.hasConfig ? 'Configured (AES-256)' : 'Not configured'}</span>
          </div>
          {maskedEntries.length > 0 ? (
            <div className="mt-1.5 space-y-0.5 font-mono text-[11px]">
              {maskedEntries.slice(0, 3).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 truncate">
                  <span className="text-[var(--ink-secondary)]">{k}:</span>
                  <span className="truncate text-[var(--ink-muted)]">{String(v ?? '••••')}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="text-xs text-[var(--ink-muted)]">
          <p>
            Last Health Check:{' '}
            <span className="font-medium text-[var(--ink-primary)]">
              {connector.lastHealthStatus ?? 'Untested'}
            </span>{' '}
            ({formatInTimezone(connector.lastHealthCheckAt)})
          </p>
          {connector.errorMessage ? (
            <p className="mt-1 rounded-lg bg-rose-50 px-2 py-1 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {connector.errorMessage}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
        <Button variant="ghost" size="sm" asChild>
          <Link to={`/settings/integrations/${connector.id}/logs`}>
            <FileCode2 className="size-3.5" aria-hidden="true" />
            Webhook Logs
          </Link>
        </Button>

        {canManage ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isTesting}
              onClick={() => onTest(connector)}
            >
              <Activity className="size-3.5" aria-hidden="true" />
              {isTesting ? 'Testing...' : 'Test'}
            </Button>
            <Button type="button" size="sm" onClick={() => onConfigure(connector)}>
              <Settings2 className="size-3.5" aria-hidden="true" />
              Configure
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
