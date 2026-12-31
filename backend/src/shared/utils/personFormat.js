/**
 * Ghép Học hàm / Học vị với Họ tên chuẩn học thuật Việt Nam, tránh lặp tiền tố (VD: "Tiến sĩ" + "TS. Nguyễn Văn An").
 */
export function formatPersonWithDegree(degree = '', fullName = '') {
  const name = String(fullName || '').trim();
  const deg = String(degree || '').trim();
  if (!name) return '';
  if (!deg) return name;

  const lowerName = name.toLowerCase();
  if (
    lowerName.startsWith('gs.') ||
    lowerName.startsWith('pgs.') ||
    lowerName.startsWith('ts.') ||
    lowerName.startsWith('ths.') ||
    lowerName.startsWith('cn.') ||
    lowerName.startsWith('ks.') ||
    lowerName.startsWith('bs.') ||
    lowerName.startsWith(deg.toLowerCase())
  ) {
    return name;
  }
  return `${deg} ${name}`;
}
