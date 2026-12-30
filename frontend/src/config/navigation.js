import {
  LayoutDashboard,
  FolderKanban,
  GraduationCap,
  BookOpenText,
  LibraryBig,
  Award,
  UsersRound,
  FileText,
  Calculator,
  Database,
  UserCheck,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import { ROLES, ROUTE_ALLOWED_ROLES, canRoleAccessPath } from './permissions.js';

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
    label: 'Dữ liệu nền & Hệ thống',
    labelsByRole: {
      [ROLES.ADMIN]: 'Dữ liệu nền & Hệ thống',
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
      {
        path: '/he-thong',
        title: 'Tài khoản & Nhật ký',
        code: 'M01',
        icon: ShieldCheck,
        roles: ROUTE_ALLOWED_ROLES['/he-thong'],
      },
      {
        path: '/ui-kit',
        title: 'Thư viện UI Kỹ thuật',
        code: 'KIT',
        icon: Layers,
        roles: ROUTE_ALLOWED_ROLES['/ui-kit'],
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
export function resolveNavInfoForRole(pathname, role) {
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
