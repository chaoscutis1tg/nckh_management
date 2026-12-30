import { Inbox, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button.jsx';

/**
 * Hiển thị khi danh sách rỗng hoặc không khớp bộ lọc (Ngoại lệ UC04: có nút xóa bộ lọc).
 */
export function EmptyState({
  icon,
  title = 'Không tìm thấy hồ sơ phù hợp',
  description = 'Thử thay đổi từ khóa hoặc xóa bộ lọc hiện tại để xem toàn bộ dữ liệu.',
  onResetFilters,
  action,
}) {
  const IconComponent = icon || Inbox;

  return (
    <div className="py-12 px-4 text-center flex flex-col items-center justify-center">
      <div className="w-12 h-12 rounded-2xl bg-accent-soft text-primary flex items-center justify-center mb-3.5">
        <IconComponent className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-bold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground max-w-md mt-1">{description}</p>

      <div className="mt-4 flex items-center gap-2.5">
        {onResetFilters && (
          <Button variant="outline" size="sm" leftIcon={RotateCcw} onClick={onResetFilters}>
            Xóa bộ lọc
          </Button>
        )}
        {action}
      </div>
    </div>
  );
}
