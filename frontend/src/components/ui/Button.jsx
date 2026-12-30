import { forwardRef } from 'react';
import { cn } from '../../lib/cn.js';
import { Spinner } from './Spinner.jsx';

const VARIANTS = {
  primary:
    'vhb-btn-primary text-on-primary hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98]',
  secondary:
    'bg-[#EBF0FC] text-[#1D2B6F] border border-[#D5DFF8] hover:bg-[#DFE7FA] hover:border-[#BCCBFA] dark:bg-[#1E2B5A] dark:text-[#E2EAFF] dark:border-[#304380] dark:hover:bg-[#26366E] dark:hover:border-[#465CA6] active:scale-[0.98]',
  outline:
    'border border-border bg-card text-foreground shadow-2xs hover:bg-surface-subtle hover:border-primary/45 hover:text-primary active:scale-[0.98]',
  ghost:
    'bg-transparent text-muted-foreground hover:bg-muted hover:text-heading active:scale-[0.98]',
  danger:
    'bg-gradient-to-b from-red-600 to-red-700 text-on-destructive shadow-xs hover:from-red-700 hover:to-red-800 hover:shadow-md active:scale-[0.98]',
};

const SIZES = {
  sm: 'min-h-9 px-3.5 py-1.5 text-xs rounded-xl',
  md: 'min-h-10.5 px-4 py-2 text-[13.5px] rounded-xl',
  lg: 'min-h-12 px-5 py-3 text-[15px] rounded-xl',
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    leftIcon: LeftIcon,
    rightIcon: RightIcon,
    className,
    disabled,
    children,
    type = 'button',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-all duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-55 disabled:pointer-events-none select-none',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <Spinner size="sm" />
      ) : LeftIcon ? (
        <LeftIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
      ) : null}
      {children}
      {!loading && RightIcon ? <RightIcon className="w-4 h-4 shrink-0" aria-hidden="true" /> : null}
    </button>
  );
});
