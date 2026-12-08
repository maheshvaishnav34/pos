import { PERMISSIONS } from '@/config/permissions.js';
import { useOfflineSyncStore } from '@/stores/offline-sync.store.js';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUserRef: { current: { permissions: string[]; isSuperAdmin?: boolean } | null } = {
  current: null,
};

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: (
    selector: (s: { user: { permissions: string[]; isSuperAdmin?: boolean } | null }) => unknown,
  ) => selector({ user: mockUserRef.current }),
}));

import { WorkspaceSwitcher } from '../WorkspaceSwitcher.js';

describe('WorkspaceSwitcher & offlineSyncStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useOfflineSyncStore.setState({
      isOnline: true,
      pendingOrders: [],
      failedPrints: [],
      lastSyncedAt: null,
    });
  });

  it('hides WorkspaceSwitcher when user only has access to 1 workspace', () => {
    mockUserRef.current = { permissions: [PERMISSIONS.KITCHEN_VIEW_KOT] };
    const { container } = render(
      <MemoryRouter initialEntries={['/kitchen/display']}>
        <WorkspaceSwitcher />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('renders WorkspaceSwitcher for multi-workspace manager on /pos', () => {
    mockUserRef.current = {
      permissions: [PERMISSIONS.DASHBOARD_VIEW, PERMISSIONS.ORDERS_CREATE, PERMISSIONS.TABLES_VIEW],
    };
    render(
      <MemoryRouter initialEntries={['/pos']}>
        <WorkspaceSwitcher />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: /POS Billing Terminal/i })).toBeInTheDocument();
  });

  it('tracks failed print jobs and markSyncedNow timestamps', () => {
    const store = useOfflineSyncStore.getState();
    store.addFailedPrintJob({ label: 'KOT-104', error: 'USB printer disconnected' });
    expect(useOfflineSyncStore.getState().failedPrints).toHaveLength(1);

    const jobId = useOfflineSyncStore.getState().failedPrints[0]?.id;
    if (jobId) {
      store.removeFailedPrintJob(jobId);
    }
    expect(useOfflineSyncStore.getState().failedPrints).toHaveLength(0);

    store.markSyncedNow();
    expect(useOfflineSyncStore.getState().lastSyncedAt).not.toBeNull();
  });
});
