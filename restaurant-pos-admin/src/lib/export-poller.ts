/**
 * Async export polling utility — polls GET /reports/exports/:id
 * until COMPLETED or FAILED matching backend `ReportExportStatus`.
 */

export type ExportStatus = 'PENDING' | 'COMPLETED' | 'FAILED';

export interface ExportJobRecord {
  id: string;
  outletId: string;
  reportType: string;
  format: 'CSV' | 'JSON';
  status: ExportStatus;
  fileUrl?: string | null;
  content?: string | null;
  errorMessage?: string | null;
  generatedAt?: string | null;
  createdAt: string;
}

/** Poll export job every `intervalMs` until COMPLETED or FAILED. */
export async function pollExportStatus(
  fetchFn: () => Promise<ExportJobRecord>,
  options: {
    intervalMs?: number;
    maxAttempts?: number;
    onStatus?: (status: ExportStatus) => void;
  } = {},
): Promise<ExportJobRecord> {
  const { intervalMs = 1500, maxAttempts = 40, onStatus } = options;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const result = await fetchFn();
    onStatus?.(result.status);
    if (result.status === 'COMPLETED' || result.status === 'FAILED') {
      return result;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
  }

  return {
    id: '',
    outletId: '',
    reportType: '',
    format: 'CSV',
    status: 'FAILED',
    errorMessage: 'Export polling timed out',
    createdAt: new Date().toISOString(),
  };
}

/** Trigger browser file download from export content string or URL. */
export function triggerExportContentDownload(job: ExportJobRecord): void {
  const ext = job.format === 'JSON' ? 'json' : 'csv';
  const mime = job.format === 'JSON' ? 'application/json' : 'text/csv;charset=utf-8';
  const filename = `${job.reportType.toLowerCase()}-${job.id.slice(0, 8)}.${ext}`;

  if (job.content) {
    const blob = new Blob([job.content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return;
  }

  if (job.fileUrl) {
    const a = document.createElement('a');
    a.href = job.fileUrl;
    a.download = filename;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }
}
