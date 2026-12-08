import { PageHeader } from '@/components/shared/PageHeader.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { parseApiError } from '@/lib/api-error.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { menuApi } from '../api/menu.api.js';

export function MenuImportExportPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const [format, setFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [content, setContent] = useState('');
  const [previewResult, setPreviewResult] = useState<{
    jobId?: string;
    totalRows?: number;
    validRows?: number;
    errors?: unknown[];
  } | null>(null);

  const previewMutation = useMutation({
    mutationFn: () => menuApi.previewImport({ businessId: businessId!, format, content }),
    onSuccess: (res) => {
      setPreviewResult(res);
      toast.success('Import preview parsed');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const commitMutation = useMutation({
    mutationFn: () =>
      menuApi.commitImport({ businessId: businessId!, jobId: previewResult!.jobId! }),
    onSuccess: (res) => {
      toast.success(`Imported ${res.importedCount ?? 0} menu items`);
      setPreviewResult(null);
      setContent('');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const handleExport = async (fmt: 'CSV' | 'JSON') => {
    try {
      const blob = await menuApi.exportMenu(businessId!, fmt);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `menu-catalog.${fmt.toLowerCase()}`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported menu as ${fmt}`);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader title="Import & Export Menu" description="Bulk CSV/JSON catalog operations." />
        <TenantScopeRequiredNotice scope="business" moduleName="Menu Import & Export" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Import & Export"
        description="Bulk-upload categories & items with validation preview, or export your live catalog."
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => void handleExport('CSV')}>
              <Download className="size-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button type="button" variant="outline" onClick={() => void handleExport('JSON')}>
              <Download className="size-4" aria-hidden="true" />
              Export JSON
            </Button>
          </div>
        }
      />

      <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Bulk Import Payload</h2>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as 'CSV' | 'JSON')}
            className="h-9 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
          >
            <option value="CSV">CSV</option>
            <option value="JSON">JSON</option>
          </select>
        </div>

        <textarea
          rows={8}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Paste CSV rows (category,name,itemType,basePrice,sku) or JSON array..."
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-3 font-mono text-xs"
        />

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={!content.trim() || previewMutation.isPending}
            onClick={() => previewMutation.mutate()}
          >
            <Upload className="size-4" aria-hidden="true" />
            {previewMutation.isPending ? 'Validating...' : 'Preview Import'}
          </Button>
          {previewResult?.jobId ? (
            <Button
              type="button"
              variant="default"
              disabled={commitMutation.isPending}
              onClick={() => commitMutation.mutate()}
            >
              Commit {previewResult.validRows ?? 0} Valid Row(s)
            </Button>
          ) : null}
        </div>

        {previewResult ? (
          <pre className="max-h-60 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-xs text-slate-100">
            {JSON.stringify(previewResult, null, 2)}
          </pre>
        ) : null}
      </div>
    </div>
  );
}
