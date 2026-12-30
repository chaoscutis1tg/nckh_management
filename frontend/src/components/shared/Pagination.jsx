import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '../ui/Button.jsx';

const LIMIT_OPTIONS = [10, 20, 50, 100];

function buildPageNumbers(current, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);

  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

/**
 * Phân trang chuẩn 10–100 dòng luôn neo cố định ở đáy bảng (tối ưu gọn 2 dòng trên Mobile, 1 dòng trên Laptop/PC).
 */
export function Pagination({
  page = 1,
  limit = 20,
  total = 0,
  onPageChange,
  onLimitChange,
  compact = false,
}) {
  const safeLimit = Math.max(1, Number(limit) || 20);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  const from = total === 0 ? 0 : (safePage - 1) * safeLimit + 1;
  const to = Math.min(safePage * safeLimit, total);
  const pageItems = buildPageNumbers(safePage, totalPages);

  return (
    <div
      className={`${
        compact ? 'px-3 py-2' : 'px-3 sm:px-5 py-2 sm:py-2.5'
      } mt-auto shrink-0 border-t border-border bg-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 text-xs text-muted-foreground`}
    >
      {/* Hàng 1 trên Mobile (căn đều 2 đầu) / Cột trái trên Laptop & PC */}
      <div className="flex items-center justify-between sm:justify-start gap-2.5 sm:gap-3">
        <span className="truncate">
          <span className="hidden sm:inline">Hiển thị </span>
          <strong className="text-foreground tabular-nums">{from}–{to}</strong>
          <span className="hidden sm:inline"> trong tổng số </span>
          <span className="sm:hidden"> / </span>
          <strong className="text-foreground tabular-nums">{total}</strong> bản ghi
        </span>

        {onLimitChange && (
          <label className="inline-flex items-center gap-1.5 shrink-0">
            <span className="hidden md:inline">Số dòng/trang:</span>
            <span className="md:hidden">Dòng:</span>
            <select
              value={safeLimit}
              onChange={(e) => {
                onLimitChange(Number(e.target.value));
                onPageChange?.(1);
              }}
              className="px-2 py-0.5 sm:py-1 rounded-lg border border-border bg-input text-foreground font-semibold focus:outline-none focus:border-primary cursor-pointer"
            >
              {LIMIT_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Hàng 2 trên Mobile (nút chuyển trang gọn cân đối) / Cột phải trên Laptop & PC */}
      <div className="flex items-center justify-between sm:justify-end gap-1.5">
        <div className="flex items-center gap-1">
          {!compact && (
            <button
              type="button"
              disabled={safePage <= 1 || !onPageChange}
              onClick={() => onPageChange?.(1)}
              aria-label="Trang đầu"
              title="Trang đầu"
              className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <Button
            variant="outline"
            size="sm"
            disabled={safePage <= 1 || !onPageChange}
            onClick={() => onPageChange?.(safePage - 1)}
            leftIcon={ChevronLeft}
          >
            Trước
          </Button>
        </div>

        <div className="hidden sm:flex items-center gap-1 px-1">
          {pageItems.map((item, idx) =>
            item === '...' ? (
              <span key={`dots-${idx}`} className="px-1.5 text-muted-foreground select-none">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={!onPageChange}
                onClick={() => onPageChange?.(item)}
                aria-current={item === safePage ? 'page' : undefined}
                className={`min-w-7 h-7 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                  item === safePage
                    ? 'bg-primary text-white shadow-xs'
                    : 'bg-card border border-border text-foreground hover:bg-accent-soft hover:text-primary'
                }`}
              >
                {item}
              </button>
            )
          )}
        </div>

        <span className="sm:hidden px-1.5 font-semibold text-foreground tabular-nums whitespace-nowrap shrink-0 text-[11.5px]">
          {safePage} / {totalPages}
        </span>

        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            disabled={safePage >= totalPages || !onPageChange}
            onClick={() => onPageChange?.(safePage + 1)}
            rightIcon={ChevronRight}
          >
            Sau
          </Button>

          {!compact && (
            <button
              type="button"
              disabled={safePage >= totalPages || !onPageChange}
              onClick={() => onPageChange?.(totalPages)}
              aria-label="Trang cuối"
              title="Trang cuối"
              className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
