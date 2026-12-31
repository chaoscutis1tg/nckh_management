import { CheckCircle2, Database, RefreshCw, ServerOff, WifiOff } from 'lucide-react';
import { OUTAGE_STATUS } from '../../lib/connectionResilience.js';
import { useConnectionStore } from '../../stores/connection.store.js';

/**
 * Thanh cảnh báo trạng thái kết nối Máy chủ / CSDL thời gian thực:
 * - Hiển thị tức thì khi máy chủ bị sập, đang khởi động lại, gián đoạn MongoDB hoặc mất mạng Wi-Fi/LAN.
 * - Trấn an người dùng không đóng tab vì dữ liệu đang nhập trên biểu mẫu vẫn được giữ nguyên 100%.
 * - Hỗ trợ nút "Kết nối lại ngay" bên cạnh cơ chế tự động kiểm tra sức khỏe máy chủ mỗi 3 giây.
 */
export function ServerStatusBanner({ compact = false }) {
  const status = useConnectionStore((s) => s.status);
  const retryCount = useConnectionStore((s) => s.retryCount);
  const isProbing = useConnectionStore((s) => s.isProbing);
  const justRecovered = useConnectionStore((s) => s.justRecovered);
  const probeNow = useConnectionStore((s) => s.probeNow);

  if (status === OUTAGE_STATUS.CONNECTED && !justRecovered) {
    return null;
  }

  if (status === OUTAGE_STATUS.CONNECTED && justRecovered) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 shadow-xs transition-all"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          Đã khôi phục kết nối máy chủ thành công — Dữ liệu trên màn hình đã được tự động đồng bộ mới nhất.
        </span>
      </div>
    );
  }

  const isOffline = status === OUTAGE_STATUS.BROWSER_OFFLINE;
  const isDbDown = status === OUTAGE_STATUS.DB_UNAVAILABLE;
  const Icon = isOffline ? WifiOff : isDbDown ? Database : ServerOff;

  const title = isOffline
    ? 'Thiết bị đang mất kết nối mạng (Wi-Fi / LAN)'
    : isDbDown
      ? 'Máy chủ đang tự động khôi phục kết nối Cơ sở dữ liệu'
      : 'Mất kết nối tạm thời tới Máy chủ NCKH VHB';

  const detail = compact
    ? 'Hệ thống đang tự động kết nối lại mỗi 3 giây. Dữ liệu bạn vừa nhập vẫn được giữ nguyên.'
    : isOffline
      ? 'Mọi nội dung bạn đang nhập trên biểu mẫu vẫn được giữ nguyên — vui lòng kiểm tra đường truyền mạng trước khi bấm Lưu.'
      : 'Hệ thống đang tự động kết nối lại mỗi 3 giây. Mọi thông tin bạn đang nhập trên màn hình vẫn được giữ nguyên — vui lòng không tải lại trang.';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`px-3.5 py-2 text-xs border-b flex flex-wrap items-center justify-between gap-2.5 shadow-xs ${
        isOffline || isDbDown
          ? 'bg-amber-500/95 text-slate-950 border-amber-600/30 dark:bg-amber-500/90 dark:text-slate-950'
          : 'bg-rose-600 text-white border-rose-700/40 dark:bg-rose-700 dark:text-white'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-black/15 shrink-0">
          <Icon className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 leading-snug">
          <span className="font-bold">{title}: </span>
          <span className="font-medium opacity-95">{detail}</span>
          {retryCount > 0 && (
            <span className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded-md bg-black/15 font-mono text-[10.5px] font-bold">
              Thử lại #{retryCount}
            </span>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={isProbing}
        onClick={() => probeNow()}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-bold transition-colors shrink-0 cursor-pointer disabled:opacity-70 ${
          isOffline || isDbDown
            ? 'bg-slate-950 text-amber-300 hover:bg-slate-900'
            : 'bg-white text-rose-700 hover:bg-rose-50'
        }`}
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
        <span>{isProbing ? 'Đang kiểm tra...' : 'Kết nối lại ngay'}</span>
      </button>
    </div>
  );
}
