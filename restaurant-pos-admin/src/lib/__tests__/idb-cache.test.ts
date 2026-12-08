import { idbCache } from '@/lib/idb-cache.js';
import { describe, expect, it, vi } from 'vitest';

describe('idbCache', () => {
  it('stores and retrieves catalog cache and form drafts cleanly', async () => {
    await idbCache.setCatalog('menu:biz-1', { itemsCount: 12 }, 60_000);
    const catalogHit = await idbCache.getCatalog<{ itemsCount: number }>('menu:biz-1');
    expect(catalogHit?.value).toEqual({ itemsCount: 12 });

    await idbCache.saveDraft('business:new', { businessName: 'Spice Garden' });
    const draftHit = await idbCache.getDraft<{ businessName: string }>('business:new');
    expect(draftHit?.value).toEqual({ businessName: 'Spice Garden' });

    await idbCache.clearDraft('business:new');
    expect(await idbCache.getDraft('business:new')).toBeNull();
  });

  it('expires stale catalog cache entries based on TTL', async () => {
    vi.useFakeTimers();
    try {
      await idbCache.setCatalog('menu:ttl', { ok: true }, 1_000);
      vi.advanceTimersByTime(1_500);
      expect(await idbCache.getCatalog('menu:ttl')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
