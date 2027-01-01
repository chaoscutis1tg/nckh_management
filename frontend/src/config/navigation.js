import {
  Activity,
  Award,
  BookOpenText,
  Calculator,
  Database,
  FileText,
  FolderKanban,
  GraduationCap,
  HardDrive,
  History,
  LayoutDashboard,
  LibraryBig,
  Mail,
  Settings2,
  Sparkles,
  UserCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { ROLES, ROUTE_ALLOWED_ROLES, canRoleAccessPath } from './permissions.js';

/**
 * Thanh điều hướng Sidebar RIÊNG BIỆT dành riêng cho Không gian Điều hành & Vận hành Hệ thống của Admin
 * (Tách hoàn toàn khỏi Sidebar Nghiệp vụ NCKH để chuyên biệt hóa công tác quản trị hạ tầng, email, tài khoản & sao lưu).
 */
export const ADMIN_CONSOLE_NAV_GROUPS = [
  {
    id: 'admin_ops',
    label: 'Vận hành & Điều hành Hệ thống',
    displayLabel: 'Vận hành & Điều hành',
    items: [
      {
        path: '/he-thong?tab=health',
        basePath: '/he-thong',
        tabKey: 'health',
        title: 'Sức khỏe & Tài nguyên',
        displayTitle: 'Sức khỏe & Tài nguyên',
        code: 'OPS',
        icon: Activity,
      },
      {
        path: '/he-thong?tab=settings',
        basePath: '/he-thong',
        tabKey: 'settings',
        title: 'Cấu hình Vận hành Hệ thống',
        displayTitle: 'Cấu hình Vận hành',
        code: 'CFG',
        icon: Settings2,
      },
      {
        path: '/he-thong?tab=emails',
        basePath: '/he-thong',
        tabKey: 'emails',
        title: 'Trung tâm Email & Mẫu thư',
        displayTitle: 'Trung tâm Email & Mẫu thư',
        code: 'MAIL',
        icon: Mail,
      },
    ],
  },
  {
    id: 'admin_security',
    label: 'Tài khoản & Kiểm soát Bảo mật',
    displayLabel: 'Tài khoản & Nhật ký',
    items: [
      {
        path: '/he-thong?tab=users',
        basePath: '/he-thong',
        tabKey: 'users',
        title: 'Tài khoản & Phân quyền',
        displayTitle: 'Tài khoản & Phân quyền',
        code: 'USR',
        icon: Users,
      },
      {
        path: '/he-thong?tab=audits',
        basePath: '/he-thong',
        tabKey: 'audits',
        title: 'Nhật ký Hoạt động Hệ thống',
        displayTitle: 'Nhật ký Hoạt động',
        code: 'LOG',
        icon: History,
      },
    ],
  },
  {
    id: 'admin_storage',
    label: 'Lưu trữ Dài hạn & Công cụ',
    displayLabel: 'Lưu trữ & Công cụ',
    items: [
      {
        path: '/he-thong?tab=storage',
        basePath: '/he-thong',
        tabKey: 'storage',
        title: 'Lưu trữ & Sao lưu 00:00',
        displayTitle: 'Lưu trữ & Sao lưu 00:00',
        code: 'BAK',
        icon: HardDrive,
      },
      {
        path: '/ui-kit',
        basePath: '/ui-kit',
        title: 'Thư viện Giao diện & Media',
        displayTitle: 'Thư viện Giao diện & Media',
        code: 'KIT',
        icon: Sparkles,
      },
    ],
  },
];

export function isAdminConsoleRoute(pathname = '') {
  const clean = String(pathname || '').split('?')[0];
  return clean === '/he-thong' || clean.startsWith('/he-thong/') || clean === '/ui-kit';
}

export function getAdminConsoleGroups() {
  return ADMIN_CONSOLE_NAV_GROUPS;
}

export const NAV_GROUPS = [
  {
    id: 'overview',
    label: 'Tổng quan & Báo cáo',
    labelsByRole: {
      [ROLES.ADMIN]: 'Điều hành & Quy đổi',
      [ROLES.STAFF]: 'Tổng quan & Báo cáo',
      [ROLES.FACULTY_LEADER]: 'Quản lý & Báo cáo Khoa',
      [ROLES.LECTURER]: 'Không gian Cá nhân',
      [ROLES.STUDENT]: 'Cổng NCKH Sinh viên',
    },
    items: [
      {
        path: '/',
        title: 'Tổng quan NCKH',
        titlesByRole: {
          [ROLES.ADMIN]: 'Tổng quan Điều hành',
          [ROLES.STAFF]: 'Tổng quan Nghiệp vụ',
          [ROLES.FACULTY_LEADER]: 'Tổng quan KHCN Khoa',
          [ROLES.LECTURER]: 'Tổng quan của tôi',
          [ROLES.STUDENT]: 'Tổng quan NCKH của tôi',
        },
        code: 'DASH',
        icon: LayoutDashboard,
        roles: ROUTE_ALLOWED_ROLES['/'],
      },
      {
        path: '/quy-doi-bao-cao',
        title: 'Quy đổi & Báo cáo Excel',
        titlesByRole: {
          [ROLES.ADMIN]: 'Quy đổi & Chốt giờ NCKH',
          [ROLES.STAFF]: 'Quy đổi & Báo cáo Excel',
          [ROLES.FACULTY_LEADER]: 'Tổng hợp Giờ NCKH Khoa',
          [ROLES.LECTURER]: 'Giờ NCKH & Định mức',
        },
        code: 'M11',
        icon: Calculator,
        roles: ROUTE_ALLOWED_ROLES['/quy-doi-bao-cao'],
      },
    ],
  },
  {
    id: 'operations',
    label: 'Nghiệp vụ KHCN & Xuất bản',
    labelsByRole: {
      [ROLES.ADMIN]: 'Nghiệp vụ KHCN & Xuất bản',
      [ROLES.STAFF]: 'Nghiệp vụ KHCN & Xuất bản',
      [ROLES.FACULTY_LEADER]: 'Hồ sơ KHCN thuộc Khoa',
      [ROLES.LECTURER]: 'Đề tài & Công trình của tôi',
      [ROLES.STUDENT]: 'Đề tài & Học thuật SV',
    },
    items: [
      {
        path: '/de-tai',
        matchPaths: ['/de-tai', '/nckh-sinh-vien'],
        title: 'Đề tài Nghiên cứu Khoa học',
        titlesByRole: {
          [ROLES.ADMIN]: 'Đề tài Nghiên cứu Khoa học',
          [ROLES.STAFF]: 'Đề tài Nghiên cứu Khoa học',
          [ROLES.FACULTY_LEADER]: 'Đề tài Nghiên cứu Khoa học',
          [ROLES.LECTURER]: 'Đề tài Nghiên cứu Khoa học',
        },
        code: 'M04·05',
        icon: FolderKanban,
        roles: [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER],
      },
      {
        path: '/nckh-sinh-vien',
        title: 'Đề tài Nghiên cứu Khoa học',
        titlesByRole: {
          [ROLES.STUDENT]: 'Đề tài Nghiên cứu Khoa học',
        },
        code: 'M05',
        icon: GraduationCap,
        roles: [ROLES.STUDENT],
      },
      {
        path: '/cong-bo',
        title: 'Công bố khoa học',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'Công bố khoa học Khoa',
          [ROLES.LECTURER]: 'Công bố khoa học của tôi',
          [ROLES.STUDENT]: 'Bài báo & Kỷ yếu tham gia',
        },
        code: 'M06',
        icon: BookOpenText,
        roles: ROUTE_ALLOWED_ROLES['/cong-bo'],
      },
      {
        path: '/tai-lieu-giang-day',
        title: 'Tài liệu giảng dạy',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'Giáo trình & Học liệu Khoa',
          [ROLES.LECTURER]: 'Giáo trình & Sách của tôi',
        },
        code: 'M07',
        icon: LibraryBig,
        roles: ROUTE_ALLOWED_ROLES['/tai-lieu-giang-day'],
      },
      {
        path: '/shtt-trien-lam',
        title: 'SHTT & Triển lãm',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'SHTT & Hội thảo Khoa',
          [ROLES.LECTURER]: 'SHTT & Sự kiện tham gia',
        },
        code: 'M08',
        icon: Award,
        roles: ROUTE_ALLOWED_ROLES['/shtt-trien-lam'],
      },
      {
        path: '/nhom-nghien-cuu',
        title: 'Nhóm nghiên cứu',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'Nhóm nghiên cứu Khoa',
          [ROLES.LECTURER]: 'Nhóm nghiên cứu của tôi',
        },
        code: 'M09',
        icon: UsersRound,
        roles: ROUTE_ALLOWED_ROLES['/nhom-nghien-cuu'],
      },
      {
        path: '/van-ban',
        title: 'Quản lý văn bản',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'Văn bản & Quy chế KHCN',
          [ROLES.LECTURER]: 'Văn bản & Biểu mẫu KHCN',
          [ROLES.STUDENT]: 'Thông báo & Thể lệ NCKH',
        },
        code: 'M10',
        icon: FileText,
        roles: ROUTE_ALLOWED_ROLES['/van-ban'],
      },
    ],
  },
  {
    id: 'foundation',
    label: 'Nhân sự & Danh mục nền',
    labelsByRole: {
      [ROLES.ADMIN]: 'Nhân sự & Danh mục chuẩn',
      [ROLES.STAFF]: 'Nhân sự & Danh mục chuẩn',
      [ROLES.FACULTY_LEADER]: 'Đội ngũ Nhân sự Khoa',
    },
    items: [
      {
        path: '/ho-so-nhan-su',
        title: 'Nhân sự & Chuyên gia',
        titlesByRole: {
          [ROLES.FACULTY_LEADER]: 'Nhân sự & GV trong Khoa',
        },
        code: 'M03',
        icon: UserCheck,
        roles: ROUTE_ALLOWED_ROLES['/ho-so-nhan-su'],
      },
      {
        path: '/danh-muc',
        title: 'Danh mục & Đơn vị',
        titlesByRole: {
          [ROLES.STAFF]: 'Tra cứu Danh mục & Đơn vị',
        },
        code: 'M02',
        icon: Database,
        roles: ROUTE_ALLOWED_ROLES['/danh-muc'],
      },
    ],
  },
];

/**
 * Trả về cấu trúc nhóm & mục Sidebar đã lọc và đổi nhãn đúng theo vai trò người dùng hiện tại.
 */
export function getNavigationGroupsForRole(role) {
  if (!role) return [];
  return NAV_GROUPS.map((group) => {
    const visibleItems = group.items
      .filter((item) =>
        Array.isArray(item.roles)
          ? item.roles.includes(role) && canRoleAccessPath(role, item.path)
          : canRoleAccessPath(role, item.path)
      )
      .map((item) => ({
        ...item,
        displayTitle: item.titlesByRole?.[role] || item.title,
      }));
    return {
      ...group,
      displayLabel: group.labelsByRole?.[role] || group.label,
      items: visibleItems,
    };
  }).filter((group) => group.items.length > 0);
}

/**
 * Tra cứu tiêu đề Breadcrumb trên Header tương ứng với đường dẫn và vai trò đang đăng nhập.
 */
export function resolveNavInfoForRole(pathname, role, search = '') {
  if (isAdminConsoleRoute(pathname)) {
    const params = new URLSearchParams(search || '');
    const tab = params.get('tab') || 'health';
    for (const grp of ADMIN_CONSOLE_NAV_GROUPS) {
      for (const item of grp.items) {
        if (pathname === '/ui-kit' && item.basePath === '/ui-kit') {
          return {
            title: item.displayTitle,
            code: item.code,
            groupLabel: 'Trung tâm Điều hành Hệ thống',
          };
        }
        if (pathname === '/he-thong' && item.tabKey === tab) {
          return {
            title: item.displayTitle,
            code: item.code,
            groupLabel: 'Trung tâm Điều hành Hệ thống',
          };
        }
      }
    }
    return {
      title: 'Trung tâm Điều hành Hệ thống',
      code: 'OPS',
      groupLabel: 'Không gian Vận hành Admin',
    };
  }

  const groups = role ? getNavigationGroupsForRole(role) : NAV_GROUPS;
  if (pathname === '/de-tai' && role && role !== ROLES.STUDENT) {
    const opsGroup = groups.find((g) => g.id === 'operations');
    return {
      title: 'Đề tài Nghiên cứu Khoa học · Giảng viên',
      code: 'M04',
      groupLabel: opsGroup?.displayLabel || 'Nghiệp vụ KHCN & Xuất bản',
    };
  }
  if (pathname === '/nckh-sinh-vien' && role && role !== ROLES.STUDENT) {
    const opsGroup = groups.find((g) => g.id === 'operations');
    return {
      title: 'Đề tài Nghiên cứu Khoa học · Sinh viên',
      code: 'M05',
      groupLabel: opsGroup?.displayLabel || 'Nghiệp vụ KHCN & Xuất bản',
    };
  }
  for (const grp of groups) {
    for (const item of grp.items) {
      if (item.path === pathname || item.matchPaths?.includes(pathname)) {
        return {
          title: item.displayTitle || item.title,
          code: item.code,
          groupLabel: grp.displayLabel || grp.label,
        };
      }
    }
  }
  return {
    title: role === ROLES.STUDENT ? 'Tổng quan NCKH của tôi' : 'Tổng quan NCKH',
    code: 'DASH',
    groupLabel: 'Tổng quan',
  };
}
