import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn.js';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-4xl 2xl:max-w-5xl',
  '2xl': 'max-w-5xl 2xl:max-w-6xl',
  full: 'max-w-[96vw]',
};

export function Modal({ open, onClose, title, description, size = 'md', footer, children }) {
  const bodyRef = useRef(null);

  useLayoutEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [open]);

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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-5">
      <div
        className="vhb-backdrop-enter fixed inset-0 bg-[#141B45]/50 dark:bg-black/65 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'vhb-modal-enter relative z-10 w-full bg-card rounded-2xl shadow-(--shadow-vhb-card) border border-border overflow-hidden flex flex-col max-h-[94dvh] sm:max-h-[91dvh]',
          SIZE_CLASSES[size] || SIZE_CLASSES.md
        )}
      >
        <div className="px-3.5 sm:px-5 lg:px-6 py-3 sm:py-3.5 border-b border-border flex items-start justify-between gap-3 shrink-0 bg-card relative z-10">
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-bold text-heading leading-snug">{title}</h2>
            {description && (
              <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="p-1.5 rounded-xl text-muted-foreground hover:text-heading hover:bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-primary shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          ref={bodyRef}
          className="px-3.5 py-3.5 sm:px-5 sm:py-4 lg:px-6 lg:py-5 overflow-y-auto overscroll-contain flex-1 min-h-0"
        >
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-6 py-3 sm:py-3.5 bg-surface-subtle border-t border-border flex flex-wrap items-center justify-end gap-2 shrink-0 relative z-10">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
