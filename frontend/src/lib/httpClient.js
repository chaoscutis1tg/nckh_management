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
    const message =
      error.response?.data?.message ||
      error.message ||
      'Không thể kết nối tới máy chủ. Vui lòng thử lại.';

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
      errors: error.response?.data?.errors || null,
    });
  }
);

export default httpClient;
