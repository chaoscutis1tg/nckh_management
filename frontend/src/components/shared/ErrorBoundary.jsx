import { Component } from 'react';
import { AlertTriangle, CheckCircle2, Home, RefreshCw, RotateCcw } from 'lucide-react';
import { OUTAGE_STATUS } from '../../lib/connectionResilience.js';
import { useConnectionStore } from '../../stores/connection.store.js';
import { Button } from '../ui/Button.jsx';

/**
 * Lớp bảo vệ giao diện mức ứng dụng (Production Error Boundary):
 * - Chống hiện tượng trắng màn hình khi có lỗi render đột xuất hoặc sập máy chủ đúng lúc chuyển trang tải gói lazy chunk.
 * - Tự động nhận biết máy chủ đã hồi sinh (`vhb:server-recovered`) để khôi phục ngay màn hình mà không làm mất phiên đăng nhập.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      serverRecovered: false,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error, serverRecovered: false };
  }

  componentDidMount() {
    if (typeof window !== 'undefined') {
      window.addEventListener('vhb:server-recovered', this.handleServerRecovered);
    }
  }

  componentWillUnmount() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('vhb:server-recovered', this.handleServerRecovered);
    }
  }

  componentDidCatch(error, info) {
    console.error('[VHB ErrorBoundary]', error, info?.componentStack);
    const msg = String(error?.message || '');
    if (
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|NetworkError/i.test(
        msg
      )
    ) {
      // Kiểm tra xem lỗi tải gói giao diện là do máy chủ tạm sập hay do vừa cập nhật bản build mới
      useConnectionStore.getState().probeNow().then((alive) => {
        if (!alive) {
          useConnectionStore.getState().reportOutage(OUTAGE_STATUS.SERVER_DOWN);
        }
      });
    }
  }

  handleServerRecovered = () => {
    if (this.state.hasError) {
      this.setState({ serverRecovered: true });
    }
  };

  handleRetryInPlace = () => {
    this.setState({ hasError: false, error: null, serverRecovered: false });
  };

  handleReload = async () => {
    const alive = await useConnectionStore.getState().probeNow();
    if (!alive && useConnectionStore.getState().status !== OUTAGE_STATUS.CONNECTED) {
      // Không gọi window.location.reload() khi máy chủ đang tắt để tránh văng ra trang lỗi ERR_CONNECTION_REFUSED của trình duyệt
      return;
    }
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null, serverRecovered: false });
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const msg = String(this.state.error?.message || 'Đã xảy ra sự cố hiển thị ngoài ý muốn.');
    const isChunkError =
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(
        msg
      );
    const connStatus = useConnectionStore.getState().status;
    const isServerDown = connStatus !== OUTAGE_STATUS.CONNECTED && !this.state.serverRecovered;

    return (
      <div className="min-h-dvh bg-background text-foreground flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-card border border-border shadow-xl p-6 space-y-4 text-center">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center mx-auto ${
              this.state.serverRecovered
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
            }`}
          >
            {this.state.serverRecovered ? (
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-heading">
              {this.state.serverRecovered
                ? 'Máy chủ đã kết nối trở lại'
                : isServerDown
                  ? 'Máy chủ đang tạm mất kết nối hoặc tự khởi động lại'
                  : isChunkError
                    ? 'Hệ thống vừa được cập nhật gói giao diện mới'
                    : 'Tạm gián đoạn hiển thị màn hình này'}
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {this.state.serverRecovered
                ? 'Kết nối tới máy chủ NCKH VHB đã được khôi phục ổn định. Bạn có thể bấm Khôi phục màn hình để tiếp tục làm việc ngay.'
                : isServerDown
                  ? 'Hệ thống đang tự động thử kết nối lại với máy chủ mỗi 3 giây ở nền. Phiên đăng nhập của bạn vẫn được giữ nguyên.'
                  : isChunkError
                    ? 'Vui lòng bấm Đồng bộ phiên bản mới để trình duyệt nạp gói giao diện mới nhất của Phần mềm Quản lý NCKH VHB.'
                    : 'Dữ liệu của bạn vẫn an toàn trên máy chủ. Bạn có thể thử khôi phục màn hình hoặc quay về Trang Tổng quan.'}
            </p>
          </div>

          {!isChunkError && !isServerDown && msg && (
            <p className="p-2.5 rounded-xl bg-surface-subtle border border-border font-mono text-[11px] text-muted-foreground break-words">
              {msg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button variant="outline" size="sm" leftIcon={Home} onClick={this.handleGoHome}>
              Về Tổng quan
            </Button>
            <Button
              variant={isChunkError && !isServerDown ? 'outline' : 'primary'}
              size="sm"
              leftIcon={RotateCcw}
              onClick={this.handleRetryInPlace}
            >
              Khôi phục màn hình
            </Button>
            {isChunkError && (
              <Button size="sm" leftIcon={RefreshCw} onClick={this.handleReload}>
                Đồng bộ phiên bản mới
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
