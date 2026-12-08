import { parseApiError } from '@/lib/api-error.js';
import {
  type ExportStatus,
  pollExportStatus,
  triggerExportContentDownload,
} from '@/lib/export-poller.js';
import { useState } from 'react';
import { toast } from 'sonner';
import { reportsApi } from '../api/reports.api.js';
import type { ReportExportFormat } from '../types/reports.types.js';

export function useExportPolling() {
  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);

  const startExport = async (
    outletId: string,
    reportType: string,
    format: ReportExportFormat,
    parameters: Record<string, unknown>,
  ) => {
    setIsExporting(true);
    setExportStatus('PENDING');
    const toastId = toast.loading(`Generating ${reportType} (${format}) export...`);

    try {
      const created = await reportsApi.requestExport(outletId, {
        reportType,
        format,
        parameters,
      });

      const finished = await pollExportStatus(() => reportsApi.getExportJob(created.id), {
        onStatus: setExportStatus,
      });

      if (finished.status === 'COMPLETED') {
        triggerExportContentDownload(finished);
        toast.success('Export ready — downloading', { id: toastId });
      } else {
        toast.error(finished.errorMessage ?? 'Export failed', { id: toastId });
      }
    } catch (err) {
      toast.error(parseApiError(err).message, { id: toastId });
      setExportStatus('FAILED');
    } finally {
      setIsExporting(false);
    }
  };

  return { startExport, isExporting, exportStatus };
}
