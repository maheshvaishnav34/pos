import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUser = {
  id: 'u-1',
  name: 'Super Admin',
  email: 'admin@restaurant-pos.dev',
  permissions: [] as string[],
  isSuperAdmin: true,
};

vi.hoisted(() => {
  if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }
});

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: (selector: (s: { user: typeof mockUser }) => unknown) =>
    selector({ user: mockUser }),
}));

import { useUiStore } from '@/stores/ui.store.js';
import { Sidebar } from '../Sidebar.js';

describe('Sidebar navigation and fixed layout', () => {
  beforeEach(() => {
    useUiStore.setState({ sidebarCollapsed: false, mobileNavOpen: false });
  });

  it('pins the desktop sidebar to viewport height with elevated z-index over Topbar', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Sidebar />
      </MemoryRouter>,
    );

    const aside = container.querySelector('aside');
    expect(aside).not.toBeNull();
    expect(aside?.className).toContain('sticky');
    expect(aside?.className).toContain('top-0');
    expect(aside?.className).toContain('h-dvh');
    expect(aside?.className).toContain('z-40');

    const collapseBtn = screen.getByRole('button', { name: /Collapse sidebar/i });
    expect(collapseBtn.className).toContain('z-50');
  });

  it('keeps section expanded and avoids false parent match on sibling child routes', () => {
    render(
      <MemoryRouter initialEntries={['/inventory/alerts']}>
        <Sidebar />
      </MemoryRouter>,
    );

    const alertsLink = screen.getByRole('link', { name: 'Low Stock Alerts' });
    const ingredientsLink = screen.getByRole('link', { name: 'Ingredients & Stock' });

    expect(alertsLink).toHaveAttribute('aria-current', 'page');
    expect(ingredientsLink).not.toHaveAttribute('aria-current', 'page');
  });

  it('keeps POS & Orders open when visiting /captain and /menu/categories does not double-highlight Overview', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/captain']}>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Captain Tablet POS' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'POS Order Builder' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );
    unmount();

    render(
      <MemoryRouter initialEntries={['/menu/categories']}>
        <Sidebar />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('allows expanding and collapsing sections via chevron toggle button', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Sidebar />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link', { name: 'Sales Analytics' })).not.toBeInTheDocument();

    const expandReportsBtn = screen.getByRole('button', {
      name: /Expand Reports & Day-End menu/i,
    });
    await user.click(expandReportsBtn);
    expect(screen.getByRole('link', { name: 'Sales Analytics' })).toBeInTheDocument();

    const collapseReportsBtn = screen.getByRole('button', {
      name: /Collapse Reports & Day-End menu/i,
    });
    await user.click(collapseReportsBtn);
    expect(screen.queryByRole('link', { name: 'Sales Analytics' })).not.toBeInTheDocument();
  });
});
