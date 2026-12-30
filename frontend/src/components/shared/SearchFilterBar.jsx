import { useState } from 'react';
import {
  ArrowUpDown,
  Building2,
  ChevronDown,
  Filter,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { Input } from '../ui/Input.jsx';
import { Select } from '../ui/Select.jsx';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { ViewModeToggle } from './ViewModeToggle.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useAuthStore } from '../../stores/auth.store.js';

const AUTO_FILTER_LABELS = {
  unit: 'Đơn vị / Khoa',
  unitId: 'Đơn vị / Khoa',
  status: 'Trạng thái hồ sơ',
  paymentStatus: 'Tiến độ chi trả',
  academicYear: 'Năm học',
  year: 'Năm',
  publishYear: 'Năm xuất bản',
  issueYear: 'Năm ban hành',
  productCategory: 'Nhóm sản phẩm',
  category: 'Phân loại',
  documentCategory: 'Loại văn bản',
  classification: 'Chỉ mục tạp chí',
  type: 'Phân loại',
  subType: 'Phân loại chi tiết',
  personType: 'Nhóm nhân sự',
  actorGroup: 'Đối tượng đề tài',
  contributorGroup: 'Đối tượng thực hiện',
  personGroup: 'Đối tượng quy đổi',
  viewScope: 'Phạm vi hiển thị',
  role: 'Vai trò tài khoản',
  level: 'Cấp quản lý',
  module: 'Phân hệ',
  action: 'Hành động',
};

function inferFilterLabel(filter) {
  if (filter.label) return filter.label;
  if (filter.key && AUTO_FILTER_LABELS[filter.key]) return AUTO_FILTER_LABELS[filter.key];
  return 'Bộ lọc';
}

/**
 * Thanh Tìm kiếm không dấu (giữ 500ms khi gõ) + Bộ lọc & Sắp xếp thích ứng đa thiết bị:
 * - Trên Điện thoại (< 640px): Thu gọn Bộ lọc & Sắp xếp vào ngăn bấm 1 chạm kèm huy hiệu đếm số bộ lọc đang bật,
 *   giúp nhường trọn không gian màn hình cho Bảng dữ liệu.
 * - Trên Tablet, Laptop & PC (>= 640px): Hiển thị trực tiếp đầy đủ các ô lọc và sắp xếp ngay trên cùng một thanh gọn đẹp.
 */
export function SearchFilterBar({
  keyword = '',
  onKeywordChange,
  searchLabel = 'Tìm kiếm nhanh (gõ có dấu hoặc không dấu)',
  searchPlaceholder = 'Tìm theo mã, tên hồ sơ, tác giả...',
  filters = [],
  sortValue,
  onSortChange,
  sortOptions = [],
  sortLabel = 'Sắp xếp danh sách',
  onReset,
  hasActiveFilters = false,
  showViewToggle = true,
}) {
  const user = useAuthStore((s) => s.user);
  const debouncedPreview = useDebounce(keyword, 500);
  const isHolding = keyword !== debouncedPreview;

  const hasSort = Array.isArray(sortOptions) && sortOptions.length > 0 && Boolean(onSortChange);
  const defaultSortVal = hasSort ? String(sortOptions[0]?.value ?? '') : '';
  const isCustomSort =
    hasSort && String(sortValue ?? '') !== '' && String(sortValue) !== defaultSortVal;

  const activeFilterCount =
    filters.filter((f) => f.value !== undefined && f.value !== null && String(f.value) !== '')
      .length + (isCustomSort ? 1 : 0);

  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const hasControls = filters.length > 0 || hasSort;
  const showReset =
    Boolean(onReset) && (hasActiveFilters || activeFilterCount > 0 || Boolean(keyword));

  const scopeBadgeText =
    user?.role === 'faculty_leader'
      ? `Phạm vi: ${user?.unit?.name || 'Khoa / Viện'}`
      : user?.role === 'lecturer' || user?.role === 'student'
        ? `Phạm vi: ${user?.unit?.name || 'Trong Khoa của tôi'}`
        : null;

  return (
    <Card className="p-2.5 sm:px-4 sm:py-3 shrink-0">
      <div className="flex flex-col lg:flex-row lg:items-end gap-2.5 lg:gap-3">
        {/* Khối Tìm kiếm từ khóa giữ 500ms + Nút mở Lọc/Sắp xếp gọn trên Mobile */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground truncate">
                <Search className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
                <span className="hidden md:inline truncate">{searchLabel}</span>
                <span className="md:hidden truncate">Tìm kiếm</span>
              </span>

              {scopeBadgeText && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-accent-soft text-primary text-[10px] sm:text-[10.5px] font-semibold shrink-0 max-w-[165px] sm:max-w-none truncate">
                  {user?.role === 'faculty_leader' ? (
                    <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{scopeBadgeText}</span>
                </span>
              )}
            </div>

            {showViewToggle && <ViewModeToggle />}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Input
                value={keyword}
                onChange={(e) => onKeywordChange?.(e.target.value)}
                leftIcon={Search}
                placeholder={searchPlaceholder}
                aria-label={searchLabel}
                className={keyword ? 'pr-20' : ''}
              />

              {keyword && (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  {isHolding && (
                    <span
                      title="Đang giữ 500ms chờ gõ xong để truy vấn"
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-accent-soft text-[10px] font-semibold text-primary"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                      500ms
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onKeywordChange?.('')}
                    aria-label="Xóa từ khóa tìm kiếm"
                    title="Xóa từ khóa"
                    className="p-1 rounded-md text-muted-foreground hover:text-heading hover:bg-muted transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Nút bấm mở Ngăn Lọc & Sắp xếp dành riêng cho Điện thoại (< 640px) */}
            {hasControls && (
              <button
                type="button"
                onClick={() => setMobileFiltersOpen((v) => !v)}
                aria-expanded={mobileFiltersOpen}
                aria-label="Mở bộ lọc và sắp xếp"
                className={`sm:hidden min-h-11 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  mobileFiltersOpen || activeFilterCount > 0
                    ? 'bg-accent-soft border-primary/45 text-primary'
                    : 'bg-surface-subtle border-border text-heading'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Lọc</span>
                {activeFilterCount > 0 && (
                  <span className="min-w-4.5 h-4.5 px-1 rounded-full bg-primary text-white text-[10px] font-bold inline-flex items-center justify-center">
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    mobileFiltersOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}

            {showReset && (
              <button
                type="button"
                onClick={onReset}
                title="Đặt lại tìm kiếm & bộ lọc"
                aria-label="Đặt lại tìm kiếm và bộ lọc"
                className="sm:hidden min-h-11 w-11 rounded-xl border border-border bg-surface-subtle hover:bg-muted text-muted-foreground hover:text-heading inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Cụm Bộ lọc + Sắp xếp: Ẩn gọn theo toggle trên Mobile, luôn hiển thị chuẩn lưới/hàng trên Tablet, Laptop & PC */}
        {(hasControls || showReset) && (
          <div
            className={`${
              mobileFiltersOpen ? 'grid pt-2 border-t border-border/70' : 'hidden'
            } grid-cols-1 gap-2.5 sm:pt-0 sm:border-0 sm:grid sm:grid-cols-2 md:grid-cols-3 lg:flex lg:flex-wrap lg:items-end lg:gap-2.5`}
          >
            {filters.map((f) => (
              <div key={f.key} className="w-full lg:w-42 xl:w-46 shrink-0">
                <span className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-1 truncate">
                  <Filter className="w-2.5 h-2.5 text-primary/80 shrink-0" aria-hidden="true" />
                  <span className="truncate">{inferFilterLabel(f)}</span>
                </span>
                <Select
                  value={f.value}
                  onChange={(e) => f.onChange?.(e.target.value)}
                  options={f.options}
                  placeholder={f.placeholder}
                  aria-label={inferFilterLabel(f)}
                />
              </div>
            ))}

            {hasSort && (
              <div className="w-full lg:w-46 xl:w-50 shrink-0">
                <span className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-1 truncate">
                  <ArrowUpDown className="w-2.5 h-2.5 text-primary shrink-0" aria-hidden="true" />
                  <span className="truncate">{sortLabel}</span>
                </span>
                <Select
                  value={sortValue || defaultSortVal}
                  onChange={(e) => onSortChange?.(e.target.value)}
                  options={sortOptions}
                  aria-label={sortLabel}
                />
              </div>
            )}

            {showReset && (
              <Button
                variant="secondary"
                size="md"
                onClick={onReset}
                leftIcon={RotateCcw}
                title="Đặt lại toàn bộ tìm kiếm, bộ lọc và sắp xếp"
                className="hidden sm:inline-flex shrink-0 min-h-11"
              >
                Đặt lại
              </Button>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
