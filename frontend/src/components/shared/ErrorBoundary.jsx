import { Component } from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button.jsx';

/**
 * Lớp bảo vệ giao diện mức ứng dụng (Production Error Boundary):
 * Chống hiện tượng trắng màn hình khi có lỗi render đột xuất hoặc đứt mạng lúc tải lazy chunk sau khi nâng cấp phiên bản mới.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    console.error('[VHB ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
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

    return (
      <div className="min-h-dvh bg-background text-foreground flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-2xl bg-card border border-border shadow-xl p-6 space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-base font-bold text-heading">
              {isChunkError
                ? 'Hệ thống vừa được cập nhật phiên bản mới'
                : 'Tạm gián đoạn hiển thị màn hình này'}
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {isChunkError
                ? 'Vui lòng tải lại trang để trình duyệt đồng bộ gói giao diện mới nhất của Phần mềm Quản lý NCKH VHB.'
                : 'Dữ liệu của bạn vẫn an toàn trên máy chủ. Bạn có thể tải lại trang hoặc quay về Trang Tổng quan.'}
            </p>
          </div>

          {!isChunkError && msg && (
            <p className="p-2.5 rounded-xl bg-surface-subtle border border-border font-mono text-[11px] text-muted-foreground break-words">
              {msg}
            </p>
          )}

          <div className="flex items-center justify-center gap-2.5 pt-1">
            <Button variant="outline" size="sm" leftIcon={Home} onClick={this.handleGoHome}>
              Về Tổng quan
            </Button>
            <Button size="sm" leftIcon={RefreshCw} onClick={this.handleReload}>
              Tải lại trang
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
