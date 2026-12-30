import axios from 'axios';
import { useAuthStore } from '../stores/auth.store.js';
import { toast } from '../stores/toast.store.js';
import { parseMutationForUndo, useUndoStore } from '../stores/undo.store.js';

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
          toast.info(`Bạn có thể bấm Ctrl + Z để khôi phục ${undoEntry.entityLabel.toLowerCase()} vừa xóa.`, {
            title: 'Đã lưu mốc Hoàn tác (Ctrl + Z)',
            actionLabel: 'Hoàn tác ngay (Ctrl+Z)',
            onAction: () =>
              useUndoStore.getState().undoLast({
                executeUndoRequest: executeUndoApi,
              }),
          });
        }
      }
    } catch {
      // ignore undo capture errors
    }
    return body;
  },
  (error) => {
    const status = error.response?.status;
    const reqUrl = String(error.config?.url || '');
    const isTimeout = error.code === 'ECONNABORTED' || String(error.message || '').includes('timeout');
    const isNetworkOffline = !error.response && (error.code === 'ERR_NETWORK' || (typeof navigator !== 'undefined' && navigator.onLine === false));

    let message = error.response?.data?.message || '';
    if (!message) {
      if (isTimeout) {
        message = 'Yêu cầu xử lý quá thời gian chờ. Vui lòng kiểm tra kết nối mạng và thử lại.';
      } else if (isNetworkOffline) {
        message = 'Thiết bị đang mất kết nối mạng hoặc máy chủ tạm thời không phản hồi.';
      } else if (status === 429) {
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
      const firstFieldMsg = Object.values(fieldErrors).find((v) => typeof v === 'string' && v.trim());
      if (firstFieldMsg && !message.includes(firstFieldMsg)) {
        message = `${message} (${firstFieldMsg})`;
      }
    }

    // Tự động thu hồi phiên trên giao diện khi JWT hết hạn / tài khoản vừa bị khóa hoặc đổi mật khẩu (tránh kẹt màn hình lỗi 401)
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
      message,
      errors: fieldErrors,
    });
  }
);

export default httpClient;
