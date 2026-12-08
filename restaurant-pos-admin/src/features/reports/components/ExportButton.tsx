import { Button } from '@/components/ui/button.js';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.js';
import { Download } from 'lucide-react';
import * as XLSX from 'xlsx';
import { useExportPolling } from '../hooks/useExportPolling.js';

export function ExportButton({
  outletId,
  reportType,
  parameters,
  localRows,
}: {
  outletId: string;
  reportType: string;
  parameters: Record<string, unknown>;
  localRows?: Array<Record<string, unknown>>;
}) {
  const { startExport, isExporting } = useExportPolling();

  const downloadXlsx = () => {
    const rows = localRows && localRows.length > 0 ? localRows : [parameters];
    const sheet = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, reportType.slice(0, 30));
    XLSX.writeFile(wb, `${reportType.toLowerCase()}.xlsx`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={isExporting}>
          <Download className="size-4" aria-hidden="true" />
          {isExporting ? 'Exporting...' : 'Export'}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          onSelect={() => void startExport(outletId, reportType, 'CSV', parameters)}
        >
          Export CSV (Server Async)
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void startExport(outletId, reportType, 'JSON', parameters)}
        >
          Export JSON (Server Async)
        </DropdownMenuItem>
        {localRows ? (
          <DropdownMenuItem onSelect={downloadXlsx}>Export Excel (.xlsx)</DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
