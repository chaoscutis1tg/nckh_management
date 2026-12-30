import { forwardRef, useId, useMemo, useState } from 'react';
import { cn } from '../../lib/cn.js';

function sanitizeDigits(raw) {
  if (raw === null || raw === undefined || raw === '') return '';
  const digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  // Xóa các số 0 đứng đầu (tránh lỗi 030000000), nhưng giữ lại '0' nếu chỉ có đúng số 0
  return digits.replace(/^0+(?=\d)/, '');
}

function formatThousandDots(digits) {
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function buildQuickSuggestions(digits) {
  const num = Number(digits || 0);
  if (!digits || num === 0) {
    return [100_000, 1_000_000, 10_000_000, 50_000_000];
  }
  if (num > 0 && num < 10_000) {
    const candidates = [num * 10_000, num * 100_000, num * 1_000_000, num * 10_000_000];
    return candidates.filter((v) => v >= 100_000 && v <= 50_000_000_000).slice(0, 3);
  }
  return [];
}

/**
 * Ô nhập tiền tệ chuẩn Việt Nam (100.000 VNĐ) dùng chung toàn hệ thống:
 * - Tự động tách dấu chấm hàng nghìn trực tiếp khi gõ (30.000.000), triệt tiêu lỗi số 0 đứng đầu (030000000).
 * - Gắn nhãn đơn vị VNĐ cố định bên phải, placeholder mặc định "100.000".
 * - Gợi ý nhanh mệnh giá (100.000 VNĐ, 1.000.000 VNĐ...) và bấm phím Mũi tên Lên/Xuống tăng giảm từng bước 100.000 VNĐ.
 */
export const CurrencyInput = forwardRef(function CurrencyInput(
  {
    label,
    required = false,
    error,
    helperText,
    value,
    onChange,
    onValueChange,
    step = 100_000,
    placeholder = '100.000',
    disabled = false,
    className,
    containerClassName,
    id,
    name,
  },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  const [focused, setFocused] = useState(false);

  const rawDigits = useMemo(() => sanitizeDigits(value), [value]);
  const displayValue = useMemo(() => formatThousandDots(rawDigits), [rawDigits]);
  const suggestions = useMemo(() => buildQuickSuggestions(rawDigits), [rawDigits]);

  const emitChange = (nextDigits) => {
    onValueChange?.(nextDigits);
    onChange?.({
      target: { name, value: nextDigits },
      currentTarget: { name, value: nextDigits },
    });
  };

  const handleInputChange = (e) => {
    const cleaned = sanitizeDigits(e.target.value);
    emitChange(cleaned);
  };

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (Number(rawDigits) || 0) + step;
      emitChange(String(next));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = Math.max(0, (Number(rawDigits) || 0) - step);
      emitChange(next === 0 ? '' : String(next));
    }
  };

  return (
    <div className={cn('space-y-1.5 relative', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200">
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}

      <div className="relative flex items-center">
        <input
          ref={ref}
          id={inputId}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-help` : undefined}
          className={cn(
            'w-full min-h-11 pl-3.5 pr-16 py-2.5 rounded-xl border bg-input text-sm font-semibold font-mono tabular-nums text-heading placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-muted disabled:text-muted-foreground',
            error
              ? 'border-destructive focus:ring-destructive/20 focus:border-destructive'
              : 'border-input-border',
            className
          )}
        />

        <span
          aria-hidden="true"
          className="pointer-events-none select-none absolute right-2.5 px-2 py-1 rounded-lg bg-accent-soft text-primary text-[11px] font-bold tracking-wide"
        >
          VNĐ
        </span>
      </div>

      {/* Dải gợi ý nhanh mệnh giá tiền Việt Nam (100.000 VNĐ...) nổi mượt mà, không đẩy lệch chiều cao hàng */}
      {focused && !disabled && suggestions.length > 0 && (
        <div className="vhb-modal-enter absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-border bg-card/98 backdrop-blur-md p-1.5 shadow-lg flex flex-wrap items-center gap-1.5">
          {suggestions.map((amt) => {
            const formatted = formatThousandDots(String(amt));
            return (
              <button
                key={amt}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  emitChange(String(amt));
                  setFocused(false);
                }}
                className="px-2.5 py-1 rounded-lg bg-surface-subtle hover:bg-primary hover:text-white text-heading text-[11px] font-mono font-semibold transition-colors cursor-pointer"
              >
                {formatted} VNĐ
              </button>
            );
          })}
        </div>
      )}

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
