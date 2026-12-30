import { forwardRef, useId } from 'react';
import { cn } from '../../lib/cn.js';

export const Input = forwardRef(function Input(
  {
    label,
    required = false,
    error,
    helperText,
    leftIcon: LeftIcon,
    rightAddon,
    className,
    containerClassName,
    id,
    ...props
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        {LeftIcon && (
          <LeftIcon
            className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined}
          className={cn(
            'w-full min-h-11 px-3.5 py-2.5 rounded-xl border bg-input text-sm text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-muted disabled:text-muted-foreground',
            LeftIcon && 'pl-10',
            rightAddon && 'pr-11',
            error ? 'border-destructive focus:ring-destructive/20 focus:border-destructive' : 'border-input-border',
            className
          )}
          {...props}
        />
        {rightAddon && <div className="absolute right-2.5 flex items-center">{rightAddon}</div>}
      </div>

      {error ? (
        <p id={`${inputId}-error`} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : helperText ? (
        <p id={`${inputId}-help`} className="text-xs text-muted-foreground">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
