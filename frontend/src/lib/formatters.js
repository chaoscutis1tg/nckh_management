/**
 * Định dạng ngày chuẩn tiếng Việt dd/mm/yyyy.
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

export const MODULE_DISPLAY_LABELS = {
  M01: 'Hệ thống',
  M02: 'Danh mục & Đơn vị',
  M03: 'Hồ sơ Nhân sự',
  M04: 'Đề tài Giảng viên',
  M05: 'Đề tài Sinh viên',
  'M04/M05': 'Giải ngân Đề tài',
  M06: 'Công bố Khoa học',
  M07: 'Học liệu & Sách',
  M08: 'SHTT & Sự kiện',
  M08_IP: 'Sở hữu Trí tuệ',
  M08_EVENT: 'Sự kiện KHCN',
  M09: 'Nhóm Nghiên cứu',
  M10: 'Văn bản KHCN',
  M11: 'Quy đổi Giờ NCKH',
  UC08: 'Tư liệu Minh chứng',
};

export const AUDIT_ACTION_LABELS = {
  LOGIN: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  CHANGE_PASSWORD: 'Đổi mật khẩu',
  REQUEST_PASSWORD_RESET: 'Yêu cầu đặt lại mật khẩu',
  UPDATE_PROFILE: 'Cập nhật hồ sơ cá nhân',
  RESET_PASSWORD: 'Đặt lại mật khẩu',
  CREATE: 'Thêm mới hồ sơ',
  UPDATE: 'Cập nhật thông tin',
  SOFT_DELETE: 'Xóa hồ sơ',
  RESTORE: 'Khôi phục hồ sơ',
  UNDO_ACTION: 'Hoàn tác thao tác',
  UPLOAD_EVIDENCE: 'Tải tệp minh chứng',
  ATTACH_CLOUD_LINK: 'Đính kèm liên kết đám mây',
  DELETE_EVIDENCE: 'Gỡ tư liệu đính kèm',
  IMPORT_EXCEL: 'Nhập dữ liệu Excel',
  EXPORT_EXCEL: 'Xuất báo cáo Excel',
  SUBMIT_PROPOSAL: 'Gửi đề xuất thuyết minh',
  FACULTY_REVIEW: 'Sơ duyệt cấp Khoa',
  OFFICE_APPROVE: 'Phê duyệt cấp Trường',
  APPROVE_PROPOSAL: 'Phê duyệt đề xuất',
  REJECT_PROPOSAL: 'Yêu cầu bổ sung thuyết minh',
  CREATE_DISBURSEMENT: 'Lập đơn giải ngân',
  APPROVE_DISBURSEMENT: 'Duyệt đơn chi phí',
  REJECT_DISBURSEMENT: 'Từ chối đơn chi phí',
  DISBURSE_PAYMENT: 'Xác nhận chuyển kinh phí',
  CONFIRM_RECEIPT: 'Xác nhận đã nhận tiền',
  REPORT_DISBURSEMENT_ISSUE: 'Phản hồi sai lệch kinh phí',
  FINALIZE_CONVERSION: 'Chốt sổ giờ NCKH',
  SEND_REMINDER_EMAIL: 'Gửi thư nhắc việc',
  AUTO_BACKUP: 'Sao lưu tự động',
  MANUAL_BACKUP: 'Tạo bản sao lưu',
  EXPORT_BACKUP: 'Tải bản sao lưu',
  RESTORE_BACKUP: 'Khôi phục dữ liệu',
  STORAGE_MAINTENANCE: 'Bảo trì lưu trữ',
  BULK_PROVISION_USERS: 'Cấp tài khoản hàng loạt',
  UPDATE_SYSTEM_SETTINGS: 'Cập nhật cấu hình hệ thống',
  TOGGLE_SETTLEMENT_LOCK: 'Đổi trạng thái khóa quyết toán',
  UNLOCK_SETTLEMENT: 'Mở khóa quyết toán',
  LOCK_SETTLEMENT: 'Khóa quyết toán',
};

const INTERNAL_TARGET_CODE_LABELS = {
  'EMAIL-DISBURSEMENT-REMINDER': 'Nhắc xác nhận kinh phí giải ngân',
  'EMAIL-DEADLINE-REMINDER': 'Nhắc hạn nghiệm thu hồ sơ',
  'NHAC-XAC-NHAN-KINH-PHI': 'Nhắc xác nhận kinh phí giải ngân',
  'NHAC-HAN-NGHIEM-THU': 'Nhắc hạn nghiệm thu hồ sơ',
  'BACKUP-00H00': 'Bản sao lưu định kỳ 00:00',
  'IMPORT-SV-1364': 'Danh sách đồng bộ sinh viên',
  global: 'Cấu hình chung toàn trường',
};

export function formatModuleLabel(code = '') {
  const raw = String(code || '').trim();
  if (!raw) return 'Hệ thống';
  return MODULE_DISPLAY_LABELS[raw] || raw.replace(/^(M\d{2}|UC\d{2}|F\d{2})$/i, 'Nghiệp vụ KHCN');
}

export function formatAuditActionLabel(action = '') {
  const raw = String(action || '').trim();
  if (!raw) return 'Thao tác';
  return AUDIT_ACTION_LABELS[raw] || raw.replace(/_/g, ' ');
}

export function formatAuditTargetCode(targetCode = '') {
  const raw = String(targetCode || '').trim();
  if (!raw) return '';
  if (INTERNAL_TARGET_CODE_LABELS[raw]) return INTERNAL_TARGET_CODE_LABELS[raw];
  return raw;
}

/**
 * Làm sạch triệt để các mã tài liệu kỹ thuật (M01–M11, UC01–UC15, F01–F09) và thuật ngữ dev
 * trong các chuỗi nhật ký/thông báo lịch sử lưu trong CSDL trước khi hiển thị cho người dùng.
 */
export function sanitizeUserFacingText(input = '') {
  if (!input) return '';
  return String(input)
    .replace(/\s*[–-]\s*chế độ\s+simulated_outbox/gi, '')
    .replace(/\(chế độ\s+simulated_outbox\)/gi, '')
    .replace(/\bsimulated_outbox\b/gi, 'hộp thư nội bộ')
    .replace(/\s*[–-]\s*chế độ\s+smtp\b/gi, ' qua máy chủ email')
    .replace(/từ hồ sơ\s+M03\b/gi, 'từ hồ sơ nhân sự')
    .replace(/danh mục\s+M0[23]\b/gi, 'danh mục hệ thống')
    .replace(/\s*\((?:M0[1-9]|M1[01]|M01[–-]M11|UC\d{1,2}|F0[1-9])\)/gi, '')
    .replace(/\bConfirm\s+2\s+phía\b/gi, 'Đối soát 2 phía')
    .replace(/\bConfirm\s+Phía\s+2\b/gi, 'Xác nhận Phía 2')
    .trim();
}
