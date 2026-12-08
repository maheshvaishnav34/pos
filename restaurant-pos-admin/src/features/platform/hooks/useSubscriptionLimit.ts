import { useEffect, useState } from 'react';
import type { SubscriptionLimitEventDetail } from '../types/platform.types.js';

export function useSubscriptionLimit() {
  const [limitDetail, setLimitDetail] = useState<SubscriptionLimitEventDetail | null>(null);

  useEffect(() => {
    const onLimitReached = (event: Event) => {
      const custom = event as CustomEvent<SubscriptionLimitEventDetail>;
      if (custom.detail) {
        setLimitDetail(custom.detail);
      }
    };

    window.addEventListener('pos:subscription-limit', onLimitReached);
    return () => {
      window.removeEventListener('pos:subscription-limit', onLimitReached);
    };
  }, []);

  return {
    limitDetail,
    dismissLimitBanner: () => setLimitDetail(null),
  };
}
