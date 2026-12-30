import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';
import { cn } from '../../lib/cn.js';

const STYLES = {
  notice: {
    box: 'bg-notice-bg border-notice-border text-notice-foreground',
    icon: null,
  },
  info: {
    box: 'bg-[#F2F5FD] border-[#D3DCF8] border-l-4 border-l-primary text-[#1A265F] dark:bg-indigo-500/14 dark:border-indigo-400/30 dark:text-indigo-100',
    icon: Info,
  },
  success: {
    box: 'bg-emerald-50/90 border-emerald-200 border-l-4 border-l-emerald-600 text-emerald-900 dark:bg-emerald-500/14 dark:border-emerald-400/30 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  warning: {
    box: 'bg-amber-50/90 border-amber-200 border-l-4 border-l-amber-500 text-amber-950 dark:bg-amber-500/14 dark:border-amber-400/30 dark:text-amber-200',
    icon: AlertTriangle,
  },
  error: {
    box: 'bg-red-50/95 border-red-200 border-l-4 border-l-destructive text-red-900 dark:bg-rose-500/14 dark:border-rose-400/30 dark:text-rose-200',
    icon: AlertCircle,
  },
};

export function Alert({ variant = 'notice', title, showIcon = true, className, children }) {
  const cfg = STYLES[variant] || STYLES.notice;
  const Icon = showIcon ? cfg.icon : null;

  return (
    <div
      role="status"
      className={cn(
        'px-4 py-3 rounded-xl border text-[13px] flex items-start gap-2.5 shadow-2xs transition-all',
        cfg.box,
        className
      )}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold mb-0.5">{title}</p>}
        <div className="leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
