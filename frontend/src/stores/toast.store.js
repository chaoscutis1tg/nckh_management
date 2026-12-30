import { create } from 'zustand';

export const useToastStore = create((set) => ({
  toasts: [],
  pushToast: ({ type = 'success', title = '', message, duration }) => {
    if (!message) return;
    const defaultMs = type === 'warning' || type === 'error' ? 4800 : 3800;
    const ms = Number(duration) > 0 ? Number(duration) : defaultMs;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    set((s) => ({
      toasts: [...s.toasts.slice(-4), { id, type, title, message, duration: ms }],
    }));

    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, ms);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'success', message, ...opts }),
  warning: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'warning', message, ...opts }),
  error: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'error', message, ...opts }),
  info: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'info', message, ...opts }),
};
