/**
 * Chuẩn hóa chuỗi tiếng Việt về chữ thường không dấu (DRY dùng chung toàn Frontend).
 */
export function normalizeVietnamese(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
