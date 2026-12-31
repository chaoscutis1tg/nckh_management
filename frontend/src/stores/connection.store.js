import { create } from 'zustand';
import { OUTAGE_STATUS } from '../lib/connectionResilience.js';
import { toast } from './toast.store.js';

const HEARTBEAT_INTERVAL_MS = 3000;
const OUTAGE_TOAST_COOLDOWN_MS = 8000;
const RECOVERED_BADGE_DURATION_MS = 4500;

let heartbeatTimer = null;
let recoveredBadgeTimer = null;
let lastOutageToastAt = 0;

function resolveHealthEndpoint() {
  const base = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
  return `${base}/health`;
}

export const useConnectionStore = create((set, get) => ({
  status:
    typeof navigator !== 'undefined' && navigator.onLine === false
      ? OUTAGE_STATUS.BROWSER_OFFLINE
      : OUTAGE_STATUS.CONNECTED,
  downSince: null,
  retryCount: 0,
  isProbing: false,
  justRecovered: false,
  lastRecoveredAt: null,

  reportOutage: (outageType, { silentToast = false } = {}) => {
    const validType =
      outageType === OUTAGE_STATUS.DB_UNAVAILABLE ||
      outageType === OUTAGE_STATUS.BROWSER_OFFLINE
        ? outageType
        : OUTAGE_STATUS.SERVER_DOWN;

    const prev = get();
    const wasConnected = prev.status === OUTAGE_STATUS.CONNECTED;
    const now = Date.now();

    set({
      status: validType,
      downSince: prev.downSince || now,
      justRecovered: false,
    });

    if (!silentToast && (wasConnected || now - lastOutageToastAt > OUTAGE_TOAST_COOLDOWN_MS)) {
      lastOutageToastAt = now;
      if (validType === OUTAGE_STATUS.BROWSER_OFFLINE) {
        toast.warning(
          'Thiết bị vừa mất kết nối mạng. Dữ liệu đang nhập trên màn hình vẫn được giữ nguyên.',
          { title: 'Mất kết nối mạng' }
        );
      } else if (validType === OUTAGE_STATUS.DB_UNAVAILABLE) {
        toast.warning(
          'Cơ sở dữ liệu đang tạm khôi phục kết nối. Hệ thống đang tự động kiểm tra mỗi 3 giây.',
          { title: 'Tạm gián đoạn Cơ sở dữ liệu' }
        );
      } else {
        toast.warning(
          'Máy chủ đang tạm mất kết nối hoặc tự khởi động lại. Mọi thông tin trên màn hình vẫn an toàn — hệ thống đang tự động kết nối lại.',
          { title: 'Đang tự động kết nối lại máy chủ' }
        );
      }
    }

    get().startHeartbeat();
  },

  reportConnected: ({ silent = false } = {}) => {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }

    const prev = get();
    if (prev.status === OUTAGE_STATUS.CONNECTED) {
      return;
    }

    const now = Date.now();
    if (recoveredBadgeTimer) {
      clearTimeout(recoveredBadgeTimer);
    }
    recoveredBadgeTimer = setTimeout(() => {
      recoveredBadgeTimer = null;
      set({ justRecovered: false });
    }, RECOVERED_BADGE_DURATION_MS);

    set({
      status: OUTAGE_STATUS.CONNECTED,
      downSince: null,
      retryCount: 0,
      isProbing: false,
      justRecovered: true,
      lastRecoveredAt: now,
    });

    if (!silent) {
      toast.success(
        'Máy chủ đã hoạt động ổn định trở lại. Dữ liệu trên màn hình đang được tự động đồng bộ.',
        { title: 'Đã khôi phục kết nối máy chủ' }
      );
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vhb:server-recovered'));
    }
  },

  probeNow: async () => {
    if (typeof window === 'undefined' || get().isProbing) {
      return false;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      set((s) => ({
        status: OUTAGE_STATUS.BROWSER_OFFLINE,
        retryCount: s.retryCount + 1,
      }));
      return false;
    }

    set({ isProbing: true });
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2800);

    try {
      const res = await fetch(`${resolveHealthEndpoint()}?_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        set((s) => ({
          status: OUTAGE_STATUS.SERVER_DOWN,
          downSince: s.downSince || Date.now(),
          retryCount: s.retryCount + 1,
          isProbing: false,
        }));
        return false;
      }

      const payload = await res.json().catch(() => null);
      const dbState = payload?.data?.mongodb?.state;

      if (dbState && dbState !== 'connected') {
        set((s) => ({
          status: OUTAGE_STATUS.DB_UNAVAILABLE,
          downSince: s.downSince || Date.now(),
          retryCount: s.retryCount + 1,
          isProbing: false,
        }));
        get().startHeartbeat();
        return false;
      }

      get().reportConnected();
      return true;
    } catch {
      clearTimeout(timeoutId);
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      set((s) => ({
        status: offline ? OUTAGE_STATUS.BROWSER_OFFLINE : OUTAGE_STATUS.SERVER_DOWN,
        downSince: s.downSince || Date.now(),
        retryCount: s.retryCount + 1,
        isProbing: false,
      }));
      get().startHeartbeat();
      return false;
    }
  },

  startHeartbeat: () => {
    if (typeof window === 'undefined' || heartbeatTimer) return;
    heartbeatTimer = setInterval(() => {
      const state = get();
      if (state.status === OUTAGE_STATUS.CONNECTED) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
        return;
      }
      state.probeNow();
    }, HEARTBEAT_INTERVAL_MS);
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => {
    useConnectionStore.getState().reportOutage(OUTAGE_STATUS.BROWSER_OFFLINE);
  });
  window.addEventListener('online', () => {
    useConnectionStore.getState().probeNow();
  });
}
