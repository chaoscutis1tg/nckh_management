import { AlertCircle, AlertTriangle, CheckCircle2, Info, Undo2, X } from 'lucide-react';
import { useToastStore } from '../../stores/toast.store.js';
import { cn } from '../../lib/cn.js';

const STYLES = {
  success: {
    box: 'border-emerald-200/90 dark:border-emerald-400/30',
    badge: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/18 dark:text-emerald-300',
    bar: 'bg-emerald-500',
    title: 'Thành công',
    Icon: CheckCircle2,
  },
  warning: {
    box: 'border-amber-300/95 dark:border-amber-400/40',
    badge: 'bg-amber-50 text-amber-600 dark:bg-amber-500/18 dark:text-amber-300',
    bar: 'bg-amber-500',
    title: 'Cảnh báo lưu ý',
    Icon: AlertTriangle,
  },
  error: {
    box: 'border-red-200/90 dark:border-rose-400/35',
    badge: 'bg-red-50 text-destructive dark:bg-rose-500/18 dark:text-rose-300',
    bar: 'bg-destructive',
    title: 'Cảnh báo lỗi',
    Icon: AlertCircle,
  },
  info: {
    box: 'border-[#C8D3F5] dark:border-indigo-400/30',
    badge: 'bg-accent-soft text-primary',
    bar: 'bg-primary',
    title: 'Thông báo hệ thống',
    Icon: Info,
  },
};

export function ToastContainer() {
  const { toasts, removeToast } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-5 right-5 z-[100] flex flex-col gap-3 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((item) => {
        const cfg = STYLES[item.type] || STYLES.info;
        const Icon = cfg.Icon;
        const animSeconds = ((item.duration || 3800) / 1000).toFixed(2);

        return (
          <div
            key={item.id}
            role={item.type === 'error' || item.type === 'warning' ? 'alert' : 'status'}
            className={cn(
              'vhb-toast-enter pointer-events-auto relative overflow-hidden bg-card/98 backdrop-blur-md rounded-2xl border shadow-[0_14px_38px_rgba(20,27,69,0.16)] dark:shadow-[0_18px_44px_rgba(3,7,20,0.72)] p-3.5 flex items-start gap-3',
              cfg.box
            )}
          >
            <div
              className={cn(
                'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                cfg.badge
              )}
            >
              <Icon className="w-4.5 h-4.5" aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0 pr-1">
              <p className="text-xs font-bold text-heading">{item.title || cfg.title}</p>
              <p className="text-[12.5px] text-muted-foreground mt-0.5 leading-snug">
                {item.message}
              </p>
              {typeof item.onAction === 'function' && (
                <button
                  type="button"
                  onClick={() => {
                    removeToast(item.id);
                    item.onAction();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-soft hover:bg-primary hover:text-white text-primary text-[11.5px] font-bold transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{item.actionLabel || 'Hoàn tác (Ctrl+Z)'}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => removeToast(item.id)}
              aria-label="Đóng thông báo"
              className="p-1 rounded-lg text-muted-foreground hover:text-heading hover:bg-muted transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>

            <div
              style={{ animationDuration: `${animSeconds}s` }}
              className={cn('vhb-toast-bar absolute bottom-0 left-0 right-0 h-[3px]', cfg.bar)}
            />
          </div>
        );
      })}
    </div>
  );
}
