import { PageHeader } from '@/components/shared/PageHeader.js';
import { SideDrawer } from '@/components/shared/SideDrawer.js';
import { StatusBadge } from '@/components/shared/StatusBadge.js';
import { TenantScopeRequiredNotice } from '@/components/shared/TenantScopeRequiredNotice.js';
import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { apiDelete, apiGet, apiPost } from '@/lib/api-client.js';
import { parseApiError } from '@/lib/api-error.js';
import { queryKeys } from '@/lib/query-keys.js';
import { useTenantStore } from '@/stores/tenant.store.js';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

interface CustomerTagRecord {
  id: string;
  name: string;
  color: string;
  discountPercent: string;
  _count?: { assignments: number };
}

interface CampaignRecord {
  id: string;
  name: string;
  triggerType: string;
  channel: string;
  status: string;
  recipientCount: number;
  sentCount: number;
  messageTemplate: string;
}

export function CampaignsTagsPage() {
  const businessId = useTenantStore((s) => s.selectedBusinessId);
  const queryClient = useQueryClient();

  const [tagOpen, setTagOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagDiscount, setTagDiscount] = useState('10');

  const [campOpen, setCampOpen] = useState(false);
  const [campName, setCampName] = useState('');
  const [triggerType, setTriggerType] = useState('BIRTHDAY');
  const [channel, setChannel] = useState('SMS');
  const [messageTemplate, setMessageTemplate] = useState(
    'Happy Birthday! Enjoy 15% off on your next dine-in visit.',
  );

  const tagsQuery = useQuery({
    queryKey: businessId ? ['crm', 'tags', businessId] : ['crm', 'tags'],
    queryFn: () => apiGet<CustomerTagRecord[]>(`/businesses/${businessId}/customer-tags`),
    enabled: Boolean(businessId),
  });

  const campaignsQuery = useQuery({
    queryKey: businessId ? ['crm', 'campaigns', businessId] : ['crm', 'campaigns'],
    queryFn: () => apiGet<CampaignRecord[]>(`/businesses/${businessId}/campaigns`),
    enabled: Boolean(businessId),
  });

  const createTagMutation = useMutation({
    mutationFn: () =>
      apiPost(`/businesses/${businessId}/customer-tags`, {
        name: tagName.trim(),
        discountPercent: tagDiscount.trim(),
      }),
    onSuccess: async () => {
      setTagOpen(false);
      setTagName('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
      await queryClient.invalidateQueries({ queryKey: ['crm', 'tags'] });
      toast.success('Customer label created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const deleteTagMutation = useMutation({
    mutationFn: (tagId: string) => apiDelete(`/businesses/${businessId}/customer-tags/${tagId}`),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', 'tags'] });
      toast.success('Tag removed');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const createCampaignMutation = useMutation({
    mutationFn: () =>
      apiPost(`/businesses/${businessId}/campaigns`, {
        name: campName.trim(),
        triggerType,
        channel,
        messageTemplate,
      }),
    onSuccess: async () => {
      setCampOpen(false);
      setCampName('');
      await queryClient.invalidateQueries({ queryKey: ['crm', 'campaigns'] });
      toast.success('Campaign created');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const executeMutation = useMutation({
    mutationFn: (id: string) => apiPost(`/businesses/${businessId}/campaigns/${id}/execute`, {}),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['crm', 'campaigns'] });
      toast.success('Campaign dispatched to eligible non-suppressed guests');
    },
    onError: (err) => toast.error(parseApiError(err).message),
  });

  if (!businessId) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Customer Labels & Retention Campaigns"
          description="VIP/Corporate tags & SMS/WhatsApp offers."
        />
        <TenantScopeRequiredNotice scope="business" moduleName="CRM Campaigns" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Labels & Retention Campaigns"
        description="Segment guests (VIP Client, Corporate Client, Premium Client) and run scheduled, birthday, or on-bill campaigns."
        actions={
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setTagOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Label
            </Button>
            <Button type="button" onClick={() => setCampOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              New Campaign
            </Button>
          </div>
        }
      />

      <div className="space-y-3">
        <h2 className="text-base font-bold">Customer Labels</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(tagsQuery.data ?? []).map((tag) => (
            <div
              key={tag.id}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div>
                <p className="font-bold text-[var(--ink-primary)]">{tag.name}</p>
                <p className="text-xs text-[var(--ink-muted)]">
                  {tag.discountPercent}% group discount • {tag._count?.assignments ?? 0} guests
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-[var(--status-danger)]"
                onClick={() => deleteTagMutation.mutate(tag.id)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-bold">Retention Campaigns</h2>
        <div className="grid gap-4 md:grid-cols-2">
          {(campaignsQuery.data ?? []).map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase text-[var(--brand-primary)]">
                    {c.triggerType} • {c.channel}
                  </p>
                  <h3 className="font-bold">{c.name}</h3>
                </div>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-2 text-xs text-[var(--ink-secondary)]">{c.messageTemplate}</p>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs">
                <span className="text-[var(--ink-muted)]">
                  Sent: {c.sentCount} / {c.recipientCount}
                </span>
                {c.status !== 'SENT' ? (
                  <Button type="button" size="sm" onClick={() => executeMutation.mutate(c.id)}>
                    <Play className="size-3.5" aria-hidden="true" />
                    Send Now
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>

      <SideDrawer open={tagOpen} onOpenChange={setTagOpen} title="Create Customer Label">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createTagMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={tagName}
            onChange={(e) => setTagName(e.target.value)}
            placeholder="VIP Client / Corporate Client"
          />
          <Input
            value={tagDiscount}
            onChange={(e) => setTagDiscount(e.target.value)}
            placeholder="Group Discount %"
            className="tabular-nums"
          />
          <Button type="submit" disabled={createTagMutation.isPending}>
            Create Label
          </Button>
        </form>
      </SideDrawer>

      <SideDrawer open={campOpen} onOpenChange={setCampOpen} title="Create Retention Campaign">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCampaignMutation.mutate();
          }}
          className="space-y-4"
        >
          <Input
            required
            value={campName}
            onChange={(e) => setCampName(e.target.value)}
            placeholder="Birthday Wishes Offer"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value)}
              className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="BIRTHDAY">Birthday</option>
              <option value="ANNIVERSARY">Anniversary</option>
              <option value="ON_BILL_PRINT">On Bill Print</option>
              <option value="SCHEDULED">Scheduled</option>
            </select>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm"
            >
              <option value="SMS">SMS</option>
              <option value="WHATSAPP">WhatsApp</option>
              <option value="EMAIL">Email</option>
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={messageTemplate}
            onChange={(e) => setMessageTemplate(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-2.5 text-sm"
          />
          <Button type="submit" disabled={createCampaignMutation.isPending}>
            Save Campaign
          </Button>
        </form>
      </SideDrawer>
    </div>
  );
}
