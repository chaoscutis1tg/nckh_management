/**
 * Ma trận phân quyền RBAC mở rộng (Mục 2 & Mục 12):
 * - Đợt hiện tại: Quản trị viên (admin), Chuyên viên Phòng QLKH&XB (staff)
 * - Đợt mở rộng: Lãnh đạo Khoa/Viện (faculty_leader), Giảng viên (lecturer), Sinh viên (student) chỉ xem theo phạm vi.
 */
export const ROLES = {
  ADMIN: 'admin',
  STAFF: 'staff',
  FACULTY_LEADER: 'faculty_leader',
  LECTURER: 'lecturer',
  STUDENT: 'student',
};

export const PERMISSIONS = {
  USERS_MANAGE: 'users:manage',
  CATALOGS_VIEW: 'catalogs:view',
  CATALOGS_MANAGE: 'catalogs:manage',
  RECORDS_VIEW: 'records:view',
  RECORDS_WRITE: 'records:write',
  RECORDS_RESTORE: 'records:restore',
  CONVERSIONS_VIEW: 'conversions:view',
  CONVERSIONS_MANAGE: 'conversions:manage',
  REPORTS_EXPORT: 'reports:export',
  AUDIT_VIEW: 'audit:view',
};

const ROLE_PERMISSIONS = {
  [ROLES.ADMIN]: Object.values(PERMISSIONS),
  [ROLES.STAFF]: [
    PERMISSIONS.CATALOGS_VIEW,
    PERMISSIONS.RECORDS_VIEW,
    PERMISSIONS.RECORDS_WRITE,
    PERMISSIONS.CONVERSIONS_VIEW,
    PERMISSIONS.REPORTS_EXPORT,
  ],
  [ROLES.FACULTY_LEADER]: [
    PERMISSIONS.CATALOGS_VIEW,
    PERMISSIONS.RECORDS_VIEW,
    PERMISSIONS.CONVERSIONS_VIEW,
    PERMISSIONS.REPORTS_EXPORT,
  ],
  [ROLES.LECTURER]: [
    PERMISSIONS.CATALOGS_VIEW,
    PERMISSIONS.RECORDS_VIEW,
    PERMISSIONS.CONVERSIONS_VIEW,
  ],
  [ROLES.STUDENT]: [
    PERMISSIONS.CATALOGS_VIEW,
    PERMISSIONS.RECORDS_VIEW,
  ],
};

export const ROLE_SCOPE = {
  [ROLES.ADMIN]: 'all',
  [ROLES.STAFF]: 'all',
  [ROLES.FACULTY_LEADER]: 'unit',
  [ROLES.LECTURER]: 'self',
  [ROLES.STUDENT]: 'self',
};

export const hasPermission = (role, permission) => {
  const granted = ROLE_PERMISSIONS[role] || [];
  return granted.includes(permission);
};
