import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Card } from '../ui/Card.jsx';
import { EmptyState } from './EmptyState.jsx';
import { Pagination } from './Pagination.jsx';
import { ViewModeToggle } from './ViewModeToggle.jsx';
import { useListViewMode } from '../../hooks/useListViewMode.js';
import { cn } from '../../lib/cn.js';

const IDENTIFIER_KEYS = new Set([
  'code',
  'requestCode',
  'rank',
  'ruleGroupCode',
  'documentNumber',
  'sortOrder',
  'module',
  'username',
  'personCode',
]);

const HEADLINE_KEYS = new Set([
  'titleVi',
  'title',
  'name',
  'fullName',
  'personName',
  'projectTitle',
  'sourceTitle',
  'label',
  'summary',
]);

const STATUS_KEYS = new Set(['status', 'twoWay', 'quotaStatus', 'isActive']);

const FULL_WIDTH_METRIC_KEYS = new Set([
  'budgetProgress',
  'indexing',
  'awards',
  'description',
  'venue',
  'rule',
  'academicIds',
]);

/**
 * Phân tách thông minh mảng cột thành bố cục Thẻ (Card) chuẩn Bento cho toàn bộ 16 danh sách của 11 phân hệ.
 */
function partitionColumnsForCard(columns = []) {
  const actionCol = columns.find((c) => c.key === 'actions') || null;
  const statusCol = columns.find((c) => STATUS_KEYS.has(c.key)) || null;

  const contentCols = columns.filter((c) => c !== actionCol && c !== statusCol);

  let idCol = contentCols.find((c) => IDENTIFIER_KEYS.has(c.key)) || null;
  let titleCol =
    contentCols.find((c) => c !== idCol && HEADLINE_KEYS.has(c.key)) || null;

  if (!titleCol && contentCols.length > 0) {
    const firstNonId = contentCols.find((c) => c !== idCol);
    if (firstNonId) {
      titleCol = firstNonId;
    } else {
      titleCol = idCol;
      idCol = null;
    }
  }

  const metaCols = contentCols.filter((c) => c !== idCol && c !== titleCol);

  return {
    idCol,
    titleCol,
    statusCol,
    metaCols,
    actionCol,
  };
}

/**
 * Danh sách dữ liệu Kép (Dạng Thẻ Card & Dạng Bảng Table) chuẩn toàn màn hình cho 11 phân hệ:
 * - Hỗ trợ chuyển đổi tức thì giữa **Dạng Thẻ (Card)** (mặc định trên Điện thoại, không cần cuộn ngang, đọc trọn tiêu đề & nút bấm)
 *   và **Dạng Bảng (Table)** (mặc định trên Laptop/PC, đối chiếu đa cột).
 * - Tự động đo tọa độ thực tế để đáy khung luôn cách mép dưới màn hình đúng `20px` (không tràn trang, cuộn mượt bên trong và giữ cố định Phân trang ở đáy).
 */
export function DataTable({
  columns = [],
  data = [],
  rowKey = '_id',
  loading = false,
  fetching = false,
  fillScreen = true,
  bottomGap = 20,
  viewMode: forcedViewMode,
  showViewToggle = false,
  renderCard,
  onRowClick,
  onResetFilters,
  emptyTitle,
  emptyDescription,
  pagination,
}) {
  const cardRef = useRef(null);
  const [fittedHeight, setFittedHeight] = useState(null);
  const { viewMode: storeViewMode } = useListViewMode();
  const activeViewMode = forcedViewMode || storeViewMode;
  const isCardView = activeViewMode === 'card';

  const cardSchema = useMemo(() => partitionColumnsForCard(columns), [columns]);

  // Fallback phân trang client-side nếu component cha không truyền prop pagination
  const [localPage, setLocalPage] = useState(1);
  const [localLimit, setLocalLimit] = useState(20);

  useLayoutEffect(() => {
    if (!fillScreen) {
      setFittedHeight(null);
      return undefined;
    }

    let rafId = null;

    const computeHeight = () => {
      const el = cardRef.current;
      if (!el) return;

      let docTop = 0;
      let node = el;
      while (node) {
        docTop += node.offsetTop || 0;
        node = node.offsetParent;
      }

      const viewportW = document.documentElement.clientWidth || window.innerWidth;
      const viewportH = document.documentElement.clientHeight || window.innerHeight;
      const hasMobileDock =
        viewportW < 768 && Boolean(document.querySelector('[data-vhb-mobile-dock="true"]'));
      const effectiveBottomGap = hasMobileDock ? bottomGap + 56 : bottomGap;
      const availableH = Math.floor(viewportH - docTop - effectiveBottomGap);
      const isDesktopOrLaptop = viewportW >= 1024;

      let nextHeight;
      if (isDesktopOrLaptop) {
        // Hỗ trợ trọn vẹn cả Laptop phóng đại 125%–150% (1280x720, 1366x768, 1536x864) lẫn Màn hình lớn (1080p, 2K, 4K) không tràn đáy 20px
        if (docTop < viewportH - 140) {
          nextHeight = Math.max(210, availableH);
        } else {
          nextHeight = Math.max(280, Math.min(560, Math.floor(viewportH * 0.65)));
        }
      } else {
        if (docTop < viewportH - 190 && availableH >= 250) {
          nextHeight = availableH;
        } else {
          nextHeight = Math.max(300, Math.min(540, Math.floor(viewportH * 0.68)));
        }
      }

      setFittedHeight((prev) => (prev === nextHeight ? prev : nextHeight));
    };

    const scheduleCompute = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(computeHeight);
    };

    computeHeight();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleCompute) : null;
    if (ro && cardRef.current?.parentElement) {
      for (const child of cardRef.current.parentElement.children) {
        if (child !== cardRef.current) {
          ro.observe(child);
        }
      }
      const mainContainer = cardRef.current.closest('main')?.parentElement;
      if (mainContainer) {
        for (const topBlock of mainContainer.children) {
          if (topBlock.tagName !== 'MAIN') {
            ro.observe(topBlock);
          }
        }
      }
    }

    window.addEventListener('resize', scheduleCompute);
    window.visualViewport?.addEventListener('resize', scheduleCompute);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', scheduleCompute);
      window.visualViewport?.addEventListener('resize', scheduleCompute);
    };
  }, [fillScreen, bottomGap]);

  const isServerPaginated = Boolean(pagination);
  const activePage = isServerPaginated ? pagination.page : localPage;
  const activeLimit = isServerPaginated ? pagination.limit : localLimit;
  const activeTotal = isServerPaginated ? pagination.total : data.length;

  const visibleRows = isServerPaginated
    ? data
    : data.slice((activePage - 1) * activeLimit, activePage * activeLimit);

  const showInitialSkeleton = loading && visibleRows.length === 0;
  const showRefreshingBar = (loading || fetching) && visibleRows.length > 0;

  return (
    <Card
      ref={cardRef}
      style={fillScreen && fittedHeight ? { height: `${fittedHeight}px` } : undefined}
      className="relative w-full overflow-hidden flex flex-col justify-between bg-card"
    >
      {/* Thanh chỉ báo tải nền mượt mà khi giữ dữ liệu trang trước (keepPreviousData) */}
      {showRefreshingBar && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-0.5 z-20 bg-gradient-to-r from-primary/20 via-primary to-primary/20 animate-pulse"
        />
      )}

      {/* Thanh chuyển đổi chế độ hiển thị cho các bảng độc lập không đi kèm SearchFilterBar */}
      {showViewToggle && (
        <div className="px-3.5 py-2 border-b border-border bg-surface-subtle/60 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-muted-foreground">
            Chế độ xem danh sách
          </span>
          <ViewModeToggle />
        </div>
      )}

      {isCardView ? (
        /* ==================== CHẾ ĐỘ 1: DẠNG THẺ (BENTO CARD VIEW - TỐI ƯU ĐIỆN THOẠI & ĐỌC NHANH) ==================== */
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain [-webkit-overflow-scrolling:touch] p-2.5 sm:p-3.5 bg-surface-subtle/45">
          {showInitialSkeleton ? (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-2.5 sm:gap-3.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-border bg-card p-3.5 space-y-3 animate-pulse"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-4 w-28 rounded-md bg-muted" />
                    <div className="h-5 w-20 rounded-full bg-muted" />
                  </div>
                  <div className="h-5 w-5/6 rounded-md bg-muted" />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="h-12 rounded-xl bg-muted/70" />
                    <div className="h-12 rounded-xl bg-muted/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : visibleRows.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 min-[1900px]:grid-cols-4 gap-2.5 sm:gap-3.5 content-start">
              {visibleRows.map((row, idx) => {
                const keyVal = row[rowKey] || row.code || idx;
                if (renderCard) {
                  return (
                    <div
                      key={keyVal}
                      style={{ animationDelay: `${Math.min(idx * 35, 245)}ms` }}
                      className="vhb-row-reveal"
                    >
                      {renderCard(row, idx)}
                    </div>
                  );
                }

                const { idCol, titleCol, statusCol, metaCols, actionCol } = cardSchema;
                const idNode = idCol
                  ? idCol.render
                    ? idCol.render(row, idx)
                    : row[idCol.key] ?? '—'
                  : null;
                const statusNode = statusCol
                  ? statusCol.render
                    ? statusCol.render(row, idx)
                    : row[statusCol.key] ?? null
                  : null;
                const titleNode = titleCol
                  ? titleCol.render
                    ? titleCol.render(row, idx)
                    : row[titleCol.key] ?? '—'
                  : null;
                const actionNode = actionCol
                  ? actionCol.render
                    ? actionCol.render(row, idx)
                    : null
                  : null;

                return (
                  <article
                    key={keyVal}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    style={{ animationDelay: `${Math.min(idx * 35, 245)}ms` }}
                    className={cn(
                      'vhb-row-reveal group relative rounded-2xl border border-border bg-card p-3.5 shadow-2xs flex flex-col justify-between gap-2.5 transition-all duration-150',
                      onRowClick &&
                        'cursor-pointer hover:border-primary/45 hover:shadow-sm active:scale-[0.995]'
                    )}
                  >
                    <div className="space-y-2.5">
                      {/* Hàng đỉnh Thẻ: Mã định danh / Đợt bên trái · Trạng thái bên phải */}
                      {(idNode || statusNode) && (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 text-xs">{idNode}</div>
                          {statusNode && (
                            <div className="shrink-0 flex items-center">{statusNode}</div>
                          )}
                        </div>
                      )}

                      {/* Khối Tiêu đề chính & Chủ nhiệm / Tác giả (mở rộng hết chiều ngang thẻ) */}
                      {titleNode && (
                        <div className="min-w-0 text-[13.5px] leading-snug [&_.max-w-md]:max-w-none [&_.max-w-sm]:max-w-none [&_.max-w-xs]:max-w-none [&_.line-clamp-1]:line-clamp-2">
                          {titleNode}
                        </div>
                      )}

                      {/* Lưới Bento 2 cột cho các thông số, kinh phí, đơn vị, năm học */}
                      {metaCols.length > 0 && (
                        <div className="grid grid-cols-2 gap-2 pt-0.5">
                          {metaCols.map((mCol, mIdx) => {
                            const isWide =
                              FULL_WIDTH_METRIC_KEYS.has(mCol.key) ||
                              metaCols.length === 1 ||
                              (metaCols.length % 2 === 1 && mIdx === metaCols.length - 1);
                            const cellVal = mCol.render
                              ? mCol.render(row, idx)
                              : row[mCol.key] ?? '—';

                            return (
                              <div
                                key={mCol.key}
                                className={cn(
                                  'rounded-xl bg-surface-subtle border border-border/65 px-2.5 py-2 min-w-0 flex flex-col justify-center',
                                  isWide && 'col-span-2'
                                )}
                              >
                                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground truncate mb-0.5">
                                  {mCol.header}
                                </span>
                                <div className="text-xs text-foreground min-w-0 [&_.max-w-xs]:max-w-none [&_.text-right]:text-left [&_.items-end]:items-start [&_.justify-end]:justify-between">
                                  {cellVal}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Chân Thẻ: Gợi ý mở chi tiết & Cụm nút Thao tác nhanh vừa tay bấm cảm ứng */}
                    {(actionNode || onRowClick) && (
                      <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2">
                        {onRowClick ? (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary group-hover:translate-x-0.5 transition-transform">
                            <span>Xem chi tiết</span>
                            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        ) : (
                          <span />
                        )}

                        {actionNode && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex flex-wrap items-center justify-end gap-1.5 ml-auto"
                          >
                            {actionNode}
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="min-h-[200px] h-full flex items-center justify-center p-4">
              <EmptyState
                title={emptyTitle}
                description={emptyDescription}
                onResetFilters={onResetFilters}
              />
            </div>
          )}
        </div>
      ) : (
        /* ==================== CHẾ ĐỘ 2: DẠNG BẢNG (EXECUTIVE FLUID TABLE - CO GIÃN TỶ LỆ 100% KHÔNG TRƯỢT NGANG) ==================== */
        <div className="flex-1 min-h-0 flex flex-col overflow-y-auto overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
          <table className="w-full min-w-[540px] lg:min-w-0 table-auto text-[12.5px] xl:text-[13px] 2xl:text-sm text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-surface-subtle text-muted-foreground text-[10.5px] xl:text-[11px] 2xl:text-xs uppercase border-b border-border shadow-[0_1px_0_var(--color-border)]">
              <tr>
                {columns.map((col) => {
                  const isIdCol = IDENTIFIER_KEYS.has(col.key);
                  const isStatusOrAction = col.key === 'actions' || STATUS_KEYS.has(col.key);
                  const isHeadlineCol = HEADLINE_KEYS.has(col.key);
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={cn(
                        'px-2.5 xl:px-3 2xl:px-4 py-2 sm:py-2.5 font-semibold tracking-wider bg-surface-subtle leading-tight',
                        isStatusOrAction || isIdCol
                          ? 'whitespace-nowrap lg:w-[1%]'
                          : 'whitespace-normal',
                        isHeadlineCol && 'lg:w-[33%] xl:w-[36%]',
                        col.align === 'center' && 'text-center',
                        col.align === 'right' && 'text-right',
                        col.className
                      )}
                    >
                      {col.header}
                    </th>
                  );
                })}
              </tr>
            </thead>

            {showInitialSkeleton ? (
              <tbody className="divide-y divide-border/70">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <tr key={idx}>
                    {columns.map((col) => (
                      <td key={col.key} className="px-2.5 xl:px-3 2xl:px-4 py-2.5">
                        <div className="h-4 rounded-md bg-muted animate-pulse w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ) : visibleRows.length > 0 ? (
              <tbody className="divide-y divide-border/70 align-top">
                {visibleRows.map((row, idx) => (
                  <tr
                    key={row[rowKey] || row.code || idx}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    style={{ animationDelay: `${Math.min(idx * 35, 245)}ms` }}
                    className={cn(
                      'vhb-row-reveal transition-colors hover:bg-surface-subtle active:bg-accent-soft/50',
                      onRowClick && 'cursor-pointer'
                    )}
                  >
                    {columns.map((col) => {
                      const isIdCol = IDENTIFIER_KEYS.has(col.key);
                      const isStatusOrAction = col.key === 'actions' || STATUS_KEYS.has(col.key);
                      const isHeadlineCol = HEADLINE_KEYS.has(col.key);
                      return (
                        <td
                          key={col.key}
                          className={cn(
                            'px-2.5 xl:px-3 2xl:px-4 py-2 xl:py-2.5 text-foreground',
                            (isIdCol || isStatusOrAction) && 'whitespace-nowrap',
                            isHeadlineCol &&
                              'min-w-[165px] [word-break:break-word] [&_.max-w-md]:max-w-none [&_.max-w-sm]:max-w-none',
                            col.align === 'center' && 'text-center',
                            col.align === 'right' && 'text-right',
                            col.cellClassName
                          )}
                        >
                          {col.render ? col.render(row, idx) : row[col.key] ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ) : null}
          </table>

          {!showInitialSkeleton && visibleRows.length === 0 && (
            <div className="flex-1 min-h-[160px] flex items-center justify-center p-4 sm:p-6">
              <EmptyState
                title={emptyTitle}
                description={emptyDescription}
                onResetFilters={onResetFilters}
              />
            </div>
          )}
        </div>
      )}

      <Pagination
        page={activePage}
        limit={activeLimit}
        total={activeTotal}
        onPageChange={isServerPaginated ? pagination.onPageChange : setLocalPage}
        onLimitChange={isServerPaginated ? pagination.onLimitChange : setLocalLimit}
      />
    </Card>
  );
}
