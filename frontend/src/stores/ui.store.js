import { create } from 'zustand';

const COLLAPSE_STORAGE_KEY = 'vhb_sidebar_collapsed';
const THEME_STORAGE_KEY = 'vhb_theme_mode';
const MOBILE_VIEW_STORAGE_KEY = 'vhb_mobile_list_view';
const DESKTOP_VIEW_STORAGE_KEY = 'vhb_desktop_list_view';

const readStorage = (key, fallback) => {
  try {
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
};

function normalizeThemeMode(raw) {
  if (raw === 'dark') return 'dark';
  if (raw === 'light') return 'light';
  if (
    raw === 'system' &&
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)')?.matches
  ) {
    return 'dark';
  }
  return 'light';
}

function normalizeViewMode(raw, fallback) {
  if (raw === 'card' || raw === 'table') return raw;
  return fallback;
}

export function applyThemeToDocument(mode = 'light') {
  if (typeof document === 'undefined') return;
  const useDark = mode === 'dark';
  document.documentElement.classList.toggle('dark', useDark);
  document.documentElement.style.colorScheme = useDark ? 'dark' : 'light';
}

const initialTheme = normalizeThemeMode(readStorage(THEME_STORAGE_KEY, 'light'));
applyThemeToDocument(initialTheme);

export const useUiStore = create((set) => ({
  sidebarOpen: false,
  sidebarCollapsed: readStorage(COLLAPSE_STORAGE_KEY, '0') === '1',
  themeMode: initialTheme, // 'light' | 'dark'

  // Lưu riêng chế độ ưa thích cho Điện thoại (mặc định 'card') và Máy tính/Laptop (mặc định 'table')
  mobileListViewMode: normalizeViewMode(readStorage(MOBILE_VIEW_STORAGE_KEY, 'card'), 'card'),
  desktopListViewMode: normalizeViewMode(readStorage(DESKTOP_VIEW_STORAGE_KEY, 'table'), 'table'),

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  setSidebarCollapsed: (collapsed) => {
    try {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // ignore
    }
    set({ sidebarCollapsed: collapsed });
  },

  toggleSidebarCollapsed: () =>
    set((s) => {
      const next = !s.sidebarCollapsed;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return { sidebarCollapsed: next };
    }),

  setThemeMode: (mode) => {
    const next = mode === 'dark' ? 'dark' : 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    applyThemeToDocument(next);
    set({ themeMode: next });
  },

  toggleThemeMode: () =>
    set((s) => {
      const next = s.themeMode === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      applyThemeToDocument(next);
      return { themeMode: next };
    }),

  setMobileListViewMode: (mode) => {
    const next = mode === 'table' ? 'table' : 'card';
    try {
      localStorage.setItem(MOBILE_VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    set({ mobileListViewMode: next });
  },

  setDesktopListViewMode: (mode) => {
    const next = mode === 'card' ? 'card' : 'table';
    try {
      localStorage.setItem(DESKTOP_VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    set({ desktopListViewMode: next });
  },
}));
