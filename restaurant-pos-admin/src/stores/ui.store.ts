import { create } from 'zustand';

export type ColorSchemePreference = 'system' | 'light' | 'dark';

const COLOR_SCHEME_STORAGE_KEY = 'color-scheme';

function readStoredPreference(): ColorSchemePreference {
  if (typeof window === 'undefined') return 'system';
  try {
    const raw = window.localStorage.getItem(COLOR_SCHEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') {
      return raw;
    }
  } catch {
    // Storage access blocked
  }
  return 'system';
}

function resolveIsDark(pref: ColorSchemePreference): boolean {
  if (pref === 'dark') return true;
  if (pref === 'light') return false;
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applySchemeToDocument(pref: ColorSchemePreference): boolean {
  const isDark = resolveIsDark(pref);
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const content = pref === 'system' ? 'light dark' : pref;
    if (meta) {
      meta.setAttribute('content', content);
    }
    document.documentElement.classList.toggle('dark', isDark);
  }
  return isDark;
}

interface UiState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  colorScheme: ColorSchemePreference;
  resolvedDark: boolean;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setColorScheme: (scheme: ColorSchemePreference) => void;
  toggleColorScheme: () => void;
  syncColorSchemeFromEnvironment: () => void;
}

const initialScheme = readStoredPreference();

export const useUiStore = create<UiState>((set, get) => ({
  sidebarCollapsed: false,
  mobileNavOpen: false,
  colorScheme: initialScheme,
  resolvedDark: resolveIsDark(initialScheme),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileNavOpen: (open) => set({ mobileNavOpen: open }),
  setColorScheme: (scheme) => {
    try {
      if (scheme === 'system') {
        window.localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
      } else {
        window.localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, scheme);
      }
    } catch {
      // Ignore storage failures safely
    }
    const resolvedDark = applySchemeToDocument(scheme);
    set({ colorScheme: scheme, resolvedDark });
  },
  // Two-state chrome toggle: revert to 'system' when target matches OS preference
  // so scheme is never accidentally pinned against future OS dark/light shifts.
  toggleColorScheme: () => {
    const currentlyDark = get().resolvedDark;
    const targetIsDark = !currentlyDark;
    const osIsDark =
      typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;

    if (targetIsDark === osIsDark) {
      get().setColorScheme('system');
    } else {
      get().setColorScheme(targetIsDark ? 'dark' : 'light');
    }
  },
  syncColorSchemeFromEnvironment: () => {
    const stored = readStoredPreference();
    const resolvedDark = applySchemeToDocument(stored);
    set({ colorScheme: stored, resolvedDark });
  },
}));
