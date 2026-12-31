import axios from 'axios';
import {
  OUTAGE_STATUS,
  TRANSIENT_GET_RETRY_DELAYS_MS,
  buildResilientErrorMessage,
  classifyOutageError,
  shouldAutoRetryRequest,
} from './connectionResilience.js';
import { useAuthStore } from '../stores/auth.store.js';
import { useConnectionStore } from '../stores/connection.store.js';
import { toast } from '../stores/toast.store.js';
import { parseMutationForUndo, useUndoStore } from '../stores/undo.store.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const httpClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function executeUndoApi(payload) {
  return httpClient.post('/undo', payload);
}

httpClient.interceptors.response.use(
  (response) => {
    const reqUrl = String(response.config?.url || '');
    // Mọi API nghiệp vụ (ngoài /health & /modules) đã qua cổng kiểm tra sẵn sàng CSDL -> xác nhận hệ thống trực tuyến hoàn toàn
    if (
      !reqUrl.includes('/health') &&
      !reqUrl.includes('/modules') &&
      useConnectionStore.getState().status !== OUTAGE_STATUS.CONNECTED
    ) {
      useConnectionStore.getState().reportConnected();
    }

    const body = response.data;
    try {
      const undoEntry = parseMutationForUndo({
        method: response.config?.method,
        url: response.config?.url,
        responseBody: body,
      });
      if (undoEntry) {
        useUndoStore.getState().pushMutation(undoEntry);
        // Với thao tác xóa / ngừng sử dụng, hiển thị luôn nút Hoàn tác nhanh 1 chạm
        if (undoEntry.operation === 'delete' || undoEntry.operation === 'deactivate') {
          toast.info(
            `Bạn có thể bấm Ctrl + Z để khôi phục ${undoEntry.entityLabel.toLowerCase()} vừa xóa.`,
            {
              title: 'Đã lưu mốc Hoàn tác (Ctrl + Z)',
              actionLabel: 'Hoàn tác ngay (Ctrl+Z)',
              onAction: () =>
                useUndoStore.getState().undoLast({
                  executeUndoRequest: executeUndoApi,
                }),
            }
          );
        }
      }
    } catch {
      // ignore undo capture errors
    }
    return body;
  },
  async (error) => {
    const config = error.config;
    const isBrowserOnline =
      typeof navigator === 'undefined' ? true : navigator.onLine !== false;

    // 1. Tự động thử lại ngầm tối đa 2 lần (650ms -> 1400ms) cho các truy vấn GET khi máy chủ tự hồi sinh nhanh (< 2s)
    if (shouldAutoRetryRequest(config, error, isBrowserOnline)) {
      const retryIdx = Number(config.__vhbRetryCount || 0);
      config.__vhbRetryCount = retryIdx + 1;
      const waitMs =
        TRANSIENT_GET_RETRY_DELAYS_MS[retryIdx] ??
        TRANSIENT_GET_RETRY_DELAYS_MS[TRANSIENT_GET_RETRY_DELAYS_MS.length - 1];
      await sleep(waitMs);
      return httpClient.request(config);
    }

    const status = error.response?.status;
    const reqUrl = String(config?.url || '');
    const method = String(config?.method || 'get').toLowerCase();
    const outageType = classifyOutageError(error, isBrowserOnline);
    const isHardOutage =
      outageType === OUTAGE_STATUS.SERVER_DOWN ||
      outageType === OUTAGE_STATUS.DB_UNAVAILABLE ||
      outageType === OUTAGE_STATUS.BROWSER_OFFLINE;

    // 2. Kích hoạt Trung tâm Cảnh báo & Tự động Kết nối lại mỗi 3 giây khi sập Server / gián đoạn MongoDB / mất mạng
    if (isHardOutage && !reqUrl.includes('/health')) {
      const isWriteAction =
        method === 'post' || method === 'put' || method === 'patch' || method === 'delete';
      // Với thao tác Ghi (Lưu form), component gọi mutate sẽ hiện toast lỗi chi tiết nên tắt toast trùng từ store
      useConnectionStore.getState().reportOutage(outageType, {
        silentToast: isWriteAction,
      });
    }

    let message = outageType
      ? buildResilientErrorMessage({ error, outageType, method })
      : error.response?.data?.message || '';

    if (!message) {
      if (status === 429) {
        message = 'Bạn đang thao tác quá nhanh. Vui lòng chờ vài giây rồi thực hiện lại.';
      } else if (status === 413) {
        message = 'Tệp hoặc dữ liệu gửi lên vượt quá dung lượng tối đa cho phép.';
      } else if (status >= 500) {
        message = 'Máy chủ đang bận hoặc gặp sự cố tạm thời. Vui lòng thử lại sau giây lát.';
      } else {
        message = error.message || 'Không thể kết nối tới máy chủ. Vui lòng thử lại.';
      }
    }

    // Gắn thông tin lỗi trường đầu tiên nếu Backend trả về 422 nhưng người dùng chưa mở đúng tab chứa ô đó
    const fieldErrors = error.response?.data?.errors || null;
    if (status === 422 && fieldErrors && typeof fieldErrors === 'object') {
      const firstFieldMsg = Object.values(fieldErrors).find(
        (v) => typeof v === 'string' && v.trim()
      );
      if (firstFieldMsg && !message.includes(firstFieldMsg)) {
        message = `${message} (${firstFieldMsg})`;
      }
    }

    // Chỉ thu hồi phiên khi máy chủ xác thực rõ mã 401 (TUYỆT ĐỐI không đăng xuất người dùng khi sập server / mất mạng!)
    if (
      status === 401 &&
      !reqUrl.includes('/auth/login') &&
      !reqUrl.includes('/auth/me')
    ) {
      const authState = useAuthStore.getState();
      if (authState.user) {
        authState.clearSession(message);
      }
    }

    return Promise.reject({
      status,
      code:
        error.response?.data?.code ||
        (isHardOutage ? 'SERVER_UNREACHABLE' : undefined),
      isOutage: isHardOutage,
      retryable: Boolean(error.response?.data?.retryable || isHardOutage || outageType === 'timeout'),
      message,
      errors: fieldErrors,
    });
  }
);

export default httpClient;
