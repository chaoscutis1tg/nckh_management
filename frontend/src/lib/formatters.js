/**
 * Định dạng ngày chuẩn tiếng Việt dd/mm/yyyy theo yêu cầu Mục 9.
 */
export function formatDateVN(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatDateTimeVN(value) {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${formatDateVN(date)} ${hh}:${min}`;
}

export function formatCurrencyVND(amount) {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (Number.isNaN(num)) return '—';
  return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(num)} VNĐ`;
}

export function formatFileSize(bytes = 0) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

/**
 * Ghép Học vị + Họ tên thông minh (tránh lặp "Tiến sĩ TS. Nguyễn Văn An" khi họ tên đã có tiền tố học vị).
 */
export function formatPersonWithDegree(academicDegree = '', fullName = '') {
  const name = String(fullName || '').trim();
  const deg = String(academicDegree || '').trim();
  if (!name) return '—';
  if (!deg) return name;
  if (/^(GS|PGS|TS|ThS|CN|KS|BS|Ths|Ts)\b\.?/i.test(name)) {
    return name;
  }
  return `${deg} ${name}`;
}
