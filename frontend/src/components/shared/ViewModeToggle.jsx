import { LayoutGrid, Table2 } from 'lucide-react';
import { useListViewMode } from '../../hooks/useListViewMode.js';
import { cn } from '../../lib/cn.js';

/**
 * Bộ chuyển đổi 2 chế độ hiển thị danh sách: Dạng Thẻ (Card) <-> Dạng Bảng (Table) dùng chung cho toàn bộ 11 phân hệ.
 */
export function ViewModeToggle({ className = '' }) {
  const { viewMode, setViewMode } = useListViewMode();

  return (
    <div
      role="group"
      aria-label="Chế độ hiển thị danh sách"
      className={cn(
        'inline-flex items-center p-0.5 rounded-xl bg-muted border border-border/80 shrink-0 select-none',
        className
      )}
    >
      <button
        type="button"
        aria-pressed={viewMode === 'card'}
        onClick={() => setViewMode('card')}
        title="Hiển thị dạng Thẻ (tối ưu đọc nhanh & cảm ứng điện thoại)"
        className={cn(
          'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
          viewMode === 'card'
            ? 'bg-primary text-white shadow-2xs'
            : 'text-muted-foreground hover:text-heading'
        )}
      >
        <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Thẻ</span>
      </button>

      <button
        type="button"
        aria-pressed={viewMode === 'table'}
        onClick={() => setViewMode('table')}
        title="Hiển thị dạng Bảng nhiều cột"
        className={cn(
          'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer',
          viewMode === 'table'
            ? 'bg-primary text-white shadow-2xs'
            : 'text-muted-foreground hover:text-heading'
        )}
      >
        <Table2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Bảng</span>
      </button>
    </div>
  );
}
