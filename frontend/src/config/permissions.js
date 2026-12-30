export const ROLES = {
  ADMIN: 'admin',
  STAFF: 'staff',
  FACULTY_LEADER: 'faculty_leader',
  LECTURER: 'lecturer',
  STUDENT: 'student',
};

export const ROLE_LABELS = {
  [ROLES.ADMIN]: 'Quản trị viên',
  [ROLES.STAFF]: 'Chuyên viên Phòng QLKH&XB',
  [ROLES.FACULTY_LEADER]: 'Lãnh đạo Khoa / Viện',
  [ROLES.LECTURER]: 'Giảng viên / Nghiên cứu viên',
  [ROLES.STUDENT]: 'Sinh viên',
};

export const ROLE_WORKSPACE_LABELS = {
  [ROLES.ADMIN]: 'Điều hành & Quản trị Toàn trường',
  [ROLES.STAFF]: 'Nghiệp vụ Phòng QLKH & Xuất bản',
  [ROLES.FACULTY_LEADER]: 'Quản lý KHCN Cấp Khoa / Viện',
  [ROLES.LECTURER]: 'Không gian Học thuật Giảng viên',
  [ROLES.STUDENT]: 'Cổng NCKH & Khởi nghiệp Sinh viên',
};

/**
 * Ma trận phân quyền truy cập Route chuẩn theo 5 vai trò nghiệp vụ ĐH Victoria Hòa Bình:
 * - admin (13 trang): Toàn quyền nghiệp vụ + Cấu hình danh mục/quy tắc + Quản trị tài khoản, sao lưu & UI Kit kỹ thuật.
 * - staff (11 trang): Điều hành nghiệp vụ KHCN, giải ngân, nhập/xuất báo cáo toàn trường & tra cứu danh mục nền (ẩn M01 & UI Kit).
 * - faculty_leader (10 trang): Giám sát sản lượng, kinh phí, giờ NCKH, nhân sự & xuất báo cáo trong phạm vi Khoa/Viện (ẩn M01, M02, UI Kit).
 * - lecturer (9 trang): Không gian cá nhân Giảng viên (giờ NCKH, đề tài tham gia, hướng dẫn SV, công bố, giáo trình, SHTT, nhóm NC, văn bản; ẩn M01, M02, M03 toàn trường, UI Kit).
 * - student (4 trang): Cổng NCKH Sinh viên tối giản (Tổng quan SV, Đề tài NCKH & Khởi nghiệp SV + xác nhận kinh phí, Bài báo tham gia, Thông báo & Thể lệ KHCN).
 */
export const ROUTE_ALLOWED_ROLES = {
  '/': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT],
  '/quy-doi-bao-cao': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
  '/de-tai': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
  '/nckh-sinh-vien': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT],
  '/cong-bo': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT],
  '/tai-lieu-giang-day': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
  '/shtt-trien-lam': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
  '/nhom-nghien-cuu': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
  '/van-ban': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT],
  '/ho-so-nhan-su': [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER],
  '/danh-muc': [ROLES.ADMIN, ROLES.STAFF],
  '/he-thong': [ROLES.ADMIN],
  '/ui-kit': [ROLES.ADMIN],
};

export function canRoleAccessPath(role, path) {
  if (!role) return false;
  const cleanPath = String(path || '/').split('?')[0] || '/';
  const allowed = ROUTE_ALLOWED_ROLES[cleanPath];
  if (!allowed) return true;
  return allowed.includes(role);
}

export function getPrimaryRecordsPathForRole(role) {
  return role === ROLES.STUDENT ? '/nckh-sinh-vien' : '/de-tai';
}
