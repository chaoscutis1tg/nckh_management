import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './app/App.jsx';
import { OUTAGE_STATUS } from './lib/connectionResilience.js';
import { useConnectionStore } from './stores/connection.store.js';

// Xử lý an toàn lỗi tải gói chunk động (`vite:preloadError`):
// - Nếu máy chủ đang sập: KHÔNG reload trang (tránh rơi vào màn hình ERR_CONNECTION_REFUSED của trình duyệt), chuyển sang chế độ tự kết nối lại.
// - Nếu máy chủ vẫn sống (vừa cập nhật bản build mới): tự động reload 1 lần duy nhất để đồng bộ gói JS mới.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    useConnectionStore
      .getState()
      .probeNow()
      .then((serverAlive) => {
        if (!serverAlive) {
          useConnectionStore.getState().reportOutage(OUTAGE_STATUS.SERVER_DOWN);
          return;
        }
        const reloadGuardKey = 'vhb_chunk_preload_reloaded';
        try {
          const lastReload = Number(sessionStorage.getItem(reloadGuardKey) || 0);
          if (Date.now() - lastReload > 15_000) {
            sessionStorage.setItem(reloadGuardKey, String(Date.now()));
            window.location.reload();
          }
        } catch {
          window.location.reload();
        }
      });
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
