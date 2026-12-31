/**
 * Bộ đệm RAM siêu tốc cho API Tổng quan (/dashboard/summary & /dashboard/analytics):
 * - Giảm 24 truy vấn MongoDB song song xuống < 0.5ms khi người dùng chuyển trang / mở tab.
 * - Tự động hủy cache TỨC THÌ (0ms stale) ngay khi có bất kỳ thao tác Tạo / Sửa / Xóa / Hoàn tác / Đọc thông báo nào.
 */
const summaryCache = new Map();
const MAX_CACHE_ENTRIES = 300;
const SUMMARY_TTL_MS = 25 * 1000;

export function buildDashboardCacheKey(prefix, user, extra = '') {
  const uid = String(user?.sub || user?._id || 'anon');
  const role = String(user?.role || '');
  const unit = String(user?.unitId || '');
  return `${prefix}:${uid}:${role}:${unit}:${extra}`;
}

export function getDashboardCache(key) {
  const hit = summaryCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    summaryCache.delete(key);
    return null;
  }
  return hit.data;
}

export function setDashboardCache(key, data, ttlMs = SUMMARY_TTL_MS) {
  if (summaryCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = summaryCache.keys().next().value;
    if (oldestKey) summaryCache.delete(oldestKey);
  }
  summaryCache.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
  });
}

export function invalidateDashboardCache() {
  if (summaryCache.size > 0) {
    summaryCache.clear();
  }
}
