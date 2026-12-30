import { forwardRef, useId } from 'react';
import { cn } from '../../lib/cn.js';

export const Textarea = forwardRef(function Textarea(
  { label, required = false, error, helperText, rows = 3, className, containerClassName, id, ...props },
  ref
) {
  const autoId = useId();
  const textareaId = id || autoId;

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label htmlFor={textareaId} className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error)}
        className={cn(
          'w-full px-3.5 py-2.5 rounded-xl border bg-input text-sm text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary',
          error ? 'border-destructive' : 'border-input-border',
          className
        )}
        {...props}
      />
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-muted-foreground">{helperText}</p>
      ) : null}
    </div>
  );
});
