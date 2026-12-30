import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

/**
 * Bộ đệm đồng bộ URLSearchParams trong cùng một chu kỳ sự kiện (event tick):
 * `useSearchParams` của React Router truyền `searchParams` cũ của lần render hiện tại vào updater,
 * nên khi gọi liên tiếp `setActiveTab('details'); setPage(1);` hoặc `setKeyword(v); setPage(1);`
 * trong cùng 1 handler, lệnh sau sẽ ghi đè mất thay đổi của lệnh trước.
 * Bộ đệm microtask này hợp nhất toàn bộ các lệnh `setValue` trong cùng 1 tick lên cùng một đối tượng URLSearchParams.
 */
let stagedPathname = null;
let stagedParams = null;
let resetScheduled = false;

function getStagedSearchParams(pathname, fallbackSearch) {
  if (!resetScheduled || stagedPathname !== pathname || !stagedParams) {
    const currentSearch =
      typeof window !== 'undefined' && window.location.pathname === pathname
        ? window.location.search
        : fallbackSearch;
    stagedPathname = pathname;
    stagedParams = new URLSearchParams(currentSearch);

    if (!resetScheduled) {
      resetScheduled = true;
      queueMicrotask(() => {
        stagedPathname = null;
        stagedParams = null;
        resetScheduled = false;
      });
    }
  }
  return stagedParams;
}

function parseParamValue(raw, defaultValue) {
  if (raw === null) return defaultValue;

  if (typeof defaultValue === 'number') {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return defaultValue;
    return defaultValue > 0 && parsed <= 0 ? defaultValue : parsed;
  }

  if (typeof defaultValue === 'boolean') {
    return raw === 'true' || raw === '1';
  }

  return raw;
}

/**
 * Đồng bộ state của tab / bộ lọc / trang / từ khóa lên thanh URL (?tab=details&page=2&unit=...)
 * giúp F5 tải lại trang, nút Back trình duyệt hoặc chia sẻ đường dẫn giữ nguyên đúng ngữ cảnh.
 */
export function useUrlState(paramKey, defaultValue) {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const value = parseParamValue(searchParams.get(paramKey), defaultValue);

  const setValue = useCallback(
    (nextOrUpdater) => {
      const workingParams = getStagedSearchParams(location.pathname, location.search);
      const currentVal = parseParamValue(workingParams.get(paramKey), defaultValue);

      const resolved =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(currentVal) : nextOrUpdater;

      const isDefault =
        resolved === defaultValue ||
        resolved === '' ||
        resolved === null ||
        resolved === undefined ||
        (typeof defaultValue === 'boolean' && resolved === false && defaultValue === false);

      if (isDefault) {
        workingParams.delete(paramKey);
      } else {
        workingParams.set(paramKey, String(resolved));
      }

      setSearchParams(new URLSearchParams(workingParams), { replace: true });
    },
    [paramKey, defaultValue, location.pathname, location.search, setSearchParams]
  );

  return [value, setValue];
}
