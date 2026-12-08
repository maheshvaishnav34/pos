import { ConfirmDialog } from '@/components/shared/ConfirmDialog.js';
import { Button } from '@/components/ui/button.js';
import { parseApiError } from '@/lib/api-error.js';
import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { customersApi } from '../api/customers.api.js';

export function GdprExportButton({
  businessId,
  customerId,
}: {
  businessId: string;
  customerId?: string;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);

  const mutation = useMutation({
    mutationFn: async () => {
      if (customerId) {
        return customersApi.getById(businessId, customerId);
      }
      return customersApi.exportGdpr(businessId);
    },
    onSuccess: (data) => {
      setConfirmOpen(false);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = customerId
        ? `customer-gdpr-${customerId.slice(0, 8)}.json`
        : `customers-gdpr-export.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('GDPR-compliant customer export downloaded');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setConfirmOpen(true)}>
        <Download className="size-4" aria-hidden="true" />
        GDPR Export
      </Button>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Export Customer PII (GDPR)?"
        description="This downloads personal customer records excluding opted-out / suppressed marketing profiles. Continue?"
        confirmLabel="Download JSON"
        isLoading={mutation.isPending}
        onConfirm={() => mutation.mutate()}
      />
    </>
  );
}
