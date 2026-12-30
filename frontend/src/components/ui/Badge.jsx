import { cn } from '../../lib/cn.js';

const VARIANTS = {
  indigo:
    'bg-[#EEF1FB] text-primary border-[#D8DFF6] dark:bg-indigo-500/18 dark:text-indigo-200 dark:border-indigo-400/30',
  neutral:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/18 dark:text-slate-200 dark:border-slate-400/25',
  success:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/16 dark:text-emerald-300 dark:border-emerald-400/30',
  warning:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/16 dark:text-amber-300 dark:border-amber-400/30',
  danger:
    'bg-red-50 text-red-700 border-red-200 dark:bg-rose-500/18 dark:text-rose-300 dark:border-rose-400/30',
  glass: 'bg-white/10 text-white/90 border-white/20 backdrop-blur-xs',
};

export function Badge({ variant = 'neutral', className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap',
        VARIANTS[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
