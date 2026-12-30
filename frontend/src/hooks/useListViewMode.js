import { useSyncExternalStore } from 'react';
import { useUiStore } from '../stores/ui.store.js';

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';

function subscribeViewport(callback) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
  if (mql.addEventListener) {
    mql.addEventListener('change', callback);
    return () => mql.removeEventListener('change', callback);
  }
  mql.addListener(callback);
  return () => mql.removeListener(callback);
}

function getIsMobileSnapshot() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

/**
 * Hook đồng bộ chế độ hiển thị danh sách (Dạng Thẻ 'card' | Dạng Bảng 'table') theo thiết bị thực tế:
 * - Điện thoại (< 768px): Tự động mặc định 'card' để đọc trọn vẹn không cần cuộn ngang.
 * - Tablet / Laptop / PC (>= 768px): Tự động mặc định 'table' để đối chiếu đa cột tốc độ cao.
 * - Cho phép người dùng bấm chuyển đổi 'card' <-> 'table' trên cả Điện thoại lẫn Máy tính và nhớ lựa chọn riêng cho từng loại màn hình.
 */
export function useListViewMode() {
  const isMobile = useSyncExternalStore(subscribeViewport, getIsMobileSnapshot, () => false);
  const mobileMode = useUiStore((s) => s.mobileListViewMode);
  const desktopMode = useUiStore((s) => s.desktopListViewMode);
  const setMobileMode = useUiStore((s) => s.setMobileListViewMode);
  const setDesktopMode = useUiStore((s) => s.setDesktopListViewMode);

  const viewMode = isMobile ? mobileMode : desktopMode;
  const setViewMode = (nextMode) => {
    if (isMobile) {
      setMobileMode(nextMode);
    } else {
      setDesktopMode(nextMode);
    }
  };

  return {
    viewMode,
    isCardView: viewMode === 'card',
    isTableView: viewMode === 'table',
    isMobile,
    setViewMode,
  };
}
