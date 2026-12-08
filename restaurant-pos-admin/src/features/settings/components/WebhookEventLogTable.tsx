import { DataTable } from '@/components/shared/DataTable.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { Button } from '@/components/ui/button.js';
import { formatInTimezone } from '@/lib/date.js';
import type { PaginationMeta } from '@/types/api.types.js';
import type { ColumnDef } from '@tanstack/react-table';
import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { WebhookEventLog } from '../types/settings.types.js';

export function WebhookEventLogTable({
  logs,
  meta,
  isLoading,
  onPageChange,
}: {
  logs: WebhookEventLog[];
  meta?: PaginationMeta;
  isLoading: boolean;
  onPageChange: (page: number) => void;
}) {
  const [selectedLog, setSelectedLog] = useState<WebhookEventLog | null>(null);

  const columns: ColumnDef<WebhookEventLog, unknown>[] = useMemo(
    () => [
      {
        id: 'timestamp',
        header: 'Timestamp',
        cell: ({ row }) => (
          <span className="text-xs text-[var(--ink-secondary)]">
            {formatInTimezone(row.original.receivedAt ?? row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'eventType',
        header: 'Event',
        cell: ({ row }) => (
          <code className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-xs font-semibold">
            {row.original.eventType ?? 'WEBHOOK_EVENT'}
          </code>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <StatusBadge status={row.original.status ?? 'RECEIVED'} />
            {row.original.httpStatus ? (
              <span className="font-mono text-xs text-[var(--ink-muted)]">
                HTTP {row.original.httpStatus}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'error',
        header: 'Details',
        cell: ({ row }) => (
          <span className="line-clamp-1 max-w-xs text-xs text-[var(--ink-muted)]">
            {row.original.errorMessage ?? 'Processed cleanly'}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setSelectedLog(row.original)}
            >
              <Eye className="size-3.5" aria-hidden="true" />
              Payload
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <>
      <DataTable
        caption="Integration webhook delivery logs"
        columns={columns}
        data={logs}
        meta={meta}
        isLoading={isLoading}
        onPageChange={onPageChange}
        emptyTitle="No webhook logs yet"
        emptyDescription="Incoming webhook callbacks and connection test traces will appear here."
      />

      <SideDrawer
        open={Boolean(selectedLog)}
        onOpenChange={(o) => !o && setSelectedLog(null)}
        title={`Webhook Event: ${selectedLog?.eventType ?? 'Log Detail'}`}
        size="lg"
      >
        {selectedLog ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--surface-subtle)] p-3 text-xs">
              <div>
                <p className="text-[var(--ink-muted)]">Received At</p>
                <p className="font-medium text-[var(--ink-primary)]">
                  {formatInTimezone(selectedLog.receivedAt ?? selectedLog.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-[var(--ink-muted)]">HTTP Status</p>
                <p className="font-mono font-medium text-[var(--ink-primary)]">
                  {selectedLog.httpStatus ?? '—'} ({selectedLog.status ?? 'N/A'})
                </p>
              </div>
            </div>

            {selectedLog.errorMessage ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                {selectedLog.errorMessage}
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase text-[var(--ink-muted)]">
                Payload JSON
              </p>
              <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
                {JSON.stringify(selectedLog.payload ?? {}, null, 2)}
              </pre>
            </div>

            {selectedLog.responseBody !== undefined ? (
              <div>
                <p className="mb-1.5 text-xs font-semibold uppercase text-[var(--ink-muted)]">
                  Response Body
                </p>
                <pre className="max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
                  {JSON.stringify(selectedLog.responseBody, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        ) : null}
      </SideDrawer>
    </>
  );
}
