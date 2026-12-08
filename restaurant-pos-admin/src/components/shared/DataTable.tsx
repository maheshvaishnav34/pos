import { Button } from '@/components/ui/button.js';
import type { PaginationMeta } from '@/types/api.types.js';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { useId } from 'react';
import { EmptyState } from './EmptyState.js';

export interface DataTableProps<TData> {
  caption: string;
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  meta?: PaginationMeta;
  isLoading?: boolean;
  onPageChange?: (nextPage: number) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

export function DataTable<TData>({
  caption,
  columns,
  data,
  meta,
  isLoading = false,
  onPageChange,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
}: DataTableProps<TData>) {
  const captionId = useId();
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: meta?.totalPages ?? -1,
  });

  if (isLoading) {
    return (
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
        <div className="h-9 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />
        <div className="h-12 w-full animate-pulse rounded-lg bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="size-6" aria-hidden="true" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-xs">
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="pos-table-region max-h-[70vh]"
      >
        <table className="text-left text-sm">
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead className="bg-[var(--surface-muted)] text-xs font-semibold tracking-wide text-[var(--ink-secondary)] uppercase">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    className="border-b border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-3 whitespace-nowrap"
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="transition-colors hover:bg-[var(--surface-muted)]/50">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-4 py-3 text-[var(--ink-primary)]">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta && onPageChange ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
          <span>
            Showing page <strong>{meta.page}</strong> of <strong>{meta.totalPages}</strong> (
            {meta.total} total)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => onPageChange(meta.page - 1)}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange(meta.page + 1)}
            >
              Next
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
