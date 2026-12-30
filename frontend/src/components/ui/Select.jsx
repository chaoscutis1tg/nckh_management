import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import { cn } from '../../lib/cn.js';
import { normalizeVietnamese as stripAccents } from '../../lib/vietnamese.js';

/**
 * Custom Dropdown Select chuẩn nhận diện VHB Royal Indigo:
 * - Thay thế hoàn toàn menu <select> đen thô mặc định của hệ điều hành bằng Popover bo tròn mượt mà (Portal).
 * - Tự động bật ô tìm nhanh không dấu khi danh sách có từ 7 lựa chọn trở lên (VD: Lĩnh vực nghiên cứu, Đơn vị).
 * - Tương thích 100% với cả Controlled (value/onChange) và Uncontrolled React Hook Form ({...register(...)}).
 */
export const Select = forwardRef(function Select(
  {
    label,
    required = false,
    error,
    helperText,
    options = [],
    placeholder,
    className,
    containerClassName,
    id,
    value,
    defaultValue,
    onChange,
    onBlur,
    name,
    disabled = false,
    ...props
  },
  forwardedRef
) {
  const autoId = useId();
  const selectId = id || autoId;

  const isControlled = value !== undefined;
  const nativeSelectRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  const [uncontrolledValue, setUncontrolledValue] = useState(() =>
    defaultValue !== undefined ? String(defaultValue) : ''
  );
  const [open, setOpen] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [menuStyle, setMenuStyle] = useState(null);

  const setMergedRef = useCallback(
    (node) => {
      if (node && nativeSelectRef.current !== node) {
        const desc = Object.getOwnPropertyDescriptor(
          window.HTMLSelectElement.prototype,
          'value'
        );
        if (desc?.get && desc?.set) {
          Object.defineProperty(node, 'value', {
            configurable: true,
            get() {
              return desc.get.call(this);
            },
            set(nextVal) {
              desc.set.call(this, nextVal);
              if (!isControlled) {
                setUncontrolledValue(String(nextVal ?? ''));
              }
            },
          });
          if (!isControlled) {
            setUncontrolledValue(String(desc.get.call(node) ?? ''));
          }
        }
      }
      nativeSelectRef.current = node;
      if (typeof forwardedRef === 'function') {
        forwardedRef(node);
      } else if (forwardedRef) {
        forwardedRef.current = node;
      }
    },
    [forwardedRef, isControlled]
  );

  const currentValue = isControlled ? String(value ?? '') : uncontrolledValue;

  const allItems = useMemo(() => {
    const list = [];
    if (placeholder) {
      list.push({ value: '', label: placeholder, isPlaceholder: true });
    }
    for (const opt of options) {
      list.push({
        value: String(opt.value ?? ''),
        label: opt.label,
        isPlaceholder: false,
      });
    }
    return list;
  }, [options, placeholder]);

  const selectedOption = useMemo(
    () =>
      allItems.find((item) => item.value === currentValue) ||
      (!placeholder && allItems[0]) ||
      null,
    [allItems, currentValue, placeholder]
  );

  const showQuickSearch = options.length >= 7;

  const filteredItems = useMemo(() => {
    if (!filterText.trim()) return allItems;
    const kw = stripAccents(filterText);
    return allItems.filter((item) => item.isPlaceholder || stripAccents(item.label).includes(kw));
  }, [allItems, filterText]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const estimatedHeight = Math.min(300, allItems.length * 40 + (showQuickSearch ? 52 : 12));
    const spaceBelow = viewportH - rect.bottom - 12;
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    setMenuStyle({
      position: 'fixed',
      left: `${Math.max(8, rect.left)}px`,
      width: `${rect.width}px`,
      ...(openUpward
        ? { bottom: `${viewportH - rect.top + 6}px` }
        : { top: `${rect.bottom + 6}px` }),
    });
  }, [allItems.length, showQuickSearch]);

  useLayoutEffect(() => {
    if (!open) return undefined;
    updatePosition();
    if (showQuickSearch) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
    return undefined;
  }, [open, updatePosition, showQuickSearch]);

  useEffect(() => {
    if (!open) return undefined;

    const handleOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
      setFilterText('');
    };

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        setFilterText('');
        triggerRef.current?.focus();
      }
    };

    const handleViewportChange = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      updatePosition();
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const handleSelectOption = (nextVal) => {
    if (!isControlled) {
      setUncontrolledValue(nextVal);
    }

    if (nativeSelectRef.current) {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        'value'
      )?.set;
      setter?.call(nativeSelectRef.current, nextVal);
      nativeSelectRef.current.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      onChange?.({
        target: { name, value: nextVal },
        currentTarget: { name, value: nextVal },
      });
    }

    setOpen(false);
    setFilterText('');
  };

  return (
    <div className={cn('space-y-1.5', containerClassName)}>
      {label && (
        <label
          id={`${selectId}-label`}
          htmlFor={selectId}
          className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200"
        >
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </label>
      )}

      <div className="relative">
        {/* Native select ẩn để giữ 100% tương thích form submit & React Hook Form ref */}
        <select
          ref={setMergedRef}
          name={name}
          value={isControlled ? currentValue : undefined}
          defaultValue={!isControlled ? defaultValue : undefined}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only pointer-events-none"
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {/* Nút bấm hiển thị chuẩn Royal Indigo */}
        <button
          ref={triggerRef}
          id={selectId}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={Boolean(error)}
          onClick={() => {
            if (!disabled) {
              setOpen((prev) => !prev);
              setFilterText('');
            }
          }}
          className={cn(
            'w-full min-h-11 px-3.5 py-2.5 pr-9 rounded-xl border bg-input text-left text-sm transition-all duration-150 flex items-center justify-between gap-2 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed',
            open && 'border-primary ring-2 ring-primary/20',
            error ? 'border-destructive' : 'border-input-border hover:border-primary/45',
            selectedOption?.isPlaceholder ? 'text-muted-foreground' : 'text-foreground font-medium',
            className
          )}
        >
          <span className="truncate block">
            {selectedOption ? selectedOption.label : placeholder || 'Chọn...'}
          </span>
          <ChevronDown
            className={cn(
              'w-4 h-4 text-slate-400 shrink-0 absolute right-3 top-1/2 -translate-y-1/2 transition-transform duration-200',
              open && 'rotate-180 text-primary'
            )}
            aria-hidden="true"
          />
        </button>
      </div>

      {open &&
        menuStyle &&
        createPortal(
          <div
            ref={menuRef}
            style={menuStyle}
            role="listbox"
            aria-labelledby={label ? `${selectId}-label` : undefined}
            className="vhb-modal-enter z-[70] rounded-2xl border border-border bg-card shadow-[0_18px_42px_rgba(20,27,69,0.16)] dark:shadow-[0_22px_50px_rgba(3,7,20,0.72)] overflow-hidden"
          >
            {showQuickSearch && (
              <div className="p-2 border-b border-border/80 bg-surface-subtle">
                <div className="relative flex items-center">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Gõ để lọc nhanh..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-border bg-input text-xs text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            <ul className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
              {filteredItems.length === 0 ? (
                <li className="px-3 py-3 text-xs text-center text-muted-foreground">
                  Không tìm thấy mục phù hợp
                </li>
              ) : (
                filteredItems.map((item) => {
                  const isSelected = item.value === currentValue;
                  return (
                    <li key={`${item.value}-${item.label}`}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectOption(item.value)}
                        className={cn(
                          'w-full px-3 py-2 rounded-xl text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer',
                          isSelected
                            ? 'bg-accent-soft text-heading font-semibold'
                            : item.isPlaceholder
                              ? 'text-muted-foreground hover:bg-surface-subtle'
                              : 'text-foreground hover:bg-surface-subtle hover:text-heading'
                        )}
                      >
                        <span className="leading-snug">{item.label}</span>
                        {isSelected && (
                          <Check className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body
        )}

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
