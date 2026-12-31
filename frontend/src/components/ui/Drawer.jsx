import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn.js';

const DRAWER_SIZES = {
  md: 'max-w-full sm:max-w-lg lg:max-w-xl 2xl:max-w-2xl',
  lg: 'max-w-full sm:max-w-xl lg:max-w-2xl 2xl:max-w-3xl',
  xl: 'max-w-full sm:max-w-2xl lg:max-w-3xl 2xl:max-w-4xl',
};

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  footer,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="vhb-backdrop-enter fixed inset-0 bg-[#141B45]/45 dark:bg-black/60 backdrop-blur-[1.5px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'vhb-drawer-enter relative z-10 w-full bg-card h-dvh shadow-2xl border-l border-border flex flex-col',
          DRAWER_SIZES[size] || DRAWER_SIZES.md
        )}
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border flex items-start justify-between gap-3 sm:gap-4 shrink-0 bg-card">
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-bold text-heading leading-snug">{title}</h2>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng chi tiết"
            className="p-1.5 rounded-xl text-muted-foreground hover:text-heading hover:bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-primary shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3.5 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-surface-subtle border-t border-border flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
