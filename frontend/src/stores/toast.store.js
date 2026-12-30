import { create } from 'zustand';

function normalizeToastOpts(opts) {
  if (!opts) return {};
  if (typeof opts === 'string') return { title: opts };
  if (typeof opts === 'object') return opts;
  return {};
}

export const useToastStore = create((set) => ({
  toasts: [],
  pushToast: ({ type = 'success', title = '', message, duration, actionLabel = '', onAction = null }) => {
    if (!message) return;
    const defaultMs = onAction ? 6200 : type === 'warning' || type === 'error' ? 4800 : 3800;
    const ms = Number(duration) > 0 ? Number(duration) : defaultMs;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    set((s) => ({
      toasts: [
        ...s.toasts.slice(-4),
        { id, type, title, message, duration: ms, actionLabel, onAction },
      ],
    }));

    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, ms);
  },
  removeToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'success', message, ...normalizeToastOpts(opts) }),
  warning: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'warning', message, ...normalizeToastOpts(opts) }),
  error: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'error', message, ...normalizeToastOpts(opts) }),
  info: (message, opts) =>
    useToastStore.getState().pushToast({ type: 'info', message, ...normalizeToastOpts(opts) }),
};
