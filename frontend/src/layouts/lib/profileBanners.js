export const PROFILE_BANNER_OPTIONS = [
  {
    key: 'royal_indigo',
    label: 'Royal Indigo',
    swatch: '#3447A5',
    gradient: 'linear-gradient(135deg, #141B45 0%, #273896 52%, #4F63E7 100%)',
  },
  {
    key: 'emerald_aurora',
    label: 'Ngọc Lục Bảo',
    swatch: '#0D9488',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #0D9488 54%, #34D399 100%)',
  },
  {
    key: 'violet_nebula',
    label: 'Tím Tinh Vân',
    swatch: '#7C3AED',
    gradient: 'linear-gradient(135deg, #2E1065 0%, #6D28D9 54%, #A78BFA 100%)',
  },
  {
    key: 'ocean_teal',
    label: 'Xanh Đại Dương',
    swatch: '#0284C7',
    gradient: 'linear-gradient(135deg, #0C4A6E 0%, #0284C7 54%, #38BDF8 100%)',
  },
  {
    key: 'sunset_amber',
    label: 'Hổ Phách',
    swatch: '#D97706',
    gradient: 'linear-gradient(135deg, #7C2D12 0%, #D97706 55%, #F59E0B 100%)',
  },
  {
    key: 'crimson_rose',
    label: 'Đỏ Hồng Ngọc',
    swatch: '#E11D48',
    gradient: 'linear-gradient(135deg, #4C0519 0%, #BE123C 54%, #FB7185 100%)',
  },
  {
    key: 'slate_executive',
    label: 'Xám Điều Hành',
    swatch: '#475569',
    gradient: 'linear-gradient(135deg, #0F172A 0%, #334155 55%, #64748B 100%)',
  },
];

export function resolveProfileBannerStyle(preset = 'royal_indigo', customColor = '#2B3B96') {
  if (preset === 'custom' && customColor) {
    return {
      background: `linear-gradient(135deg, #111836 0%, ${customColor} 65%, ${customColor}dd 100%)`,
    };
  }
  const found =
    PROFILE_BANNER_OPTIONS.find((b) => b.key === preset) || PROFILE_BANNER_OPTIONS[0];
  return { background: found.gradient };
}

export function getUserInitials(fullName = '') {
  const parts = String(fullName || '')
    .replace(/^(GS|PGS|TS|ThS|CN|KS|BS)\.?(\s+|$)/gi, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VH';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getDefaultRoleBio(role, unitName = '') {
  switch (role) {
    case 'admin':
      return 'Quản trị và vận hành hạ tầng dữ liệu Nghiên cứu Khoa học & Xuất bản toàn Trường Đại học Victoria Hòa Bình.';
    case 'staff':
      return 'Chuyên viên phụ trách thẩm định hồ sơ đề tài, hội đồng nghiệm thu, giải ngân kinh phí và tổng hợp báo cáo KHCN.';
    case 'faculty_leader':
      return `Quản lý, định hướng hoạt động nghiên cứu khoa học, công bố học thuật và đội ngũ giảng viên tại ${unitName || 'Khoa / Viện'}.`;
    case 'lecturer':
      return `Giảng viên nghiên cứu khoa học, chủ trì đề tài, biên soạn học liệu và hướng dẫn sinh viên NCKH tại ${unitName || 'Trường ĐH Victoria Hòa Bình'}.`;
    case 'student':
      return `Sinh viên tham gia nghiên cứu khoa học và dự án đổi mới sáng tạo khởi nghiệp tại ${unitName || 'Trường ĐH Victoria Hòa Bình'}.`;
    default:
      return 'Thành viên Không gian Nghiên cứu Khoa học – Trường Đại học Victoria Hòa Bình.';
  }
}

export function getDefaultRoleHeadline(role) {
  switch (role) {
    case 'admin':
      return 'Điều hành Hệ thống & Quản trị Dữ liệu KHCN';
    case 'staff':
      return 'Chuyên viên Phòng Quản lý Khoa học và Xuất bản';
    case 'faculty_leader':
      return 'Lãnh đạo Đơn vị Học thuật / Khoa – Viện';
    case 'lecturer':
      return 'Giảng viên & Nhà nghiên cứu';
    case 'student':
      return 'Sinh viên Nghiên cứu Khoa học';
    default:
      return 'Thành viên VHB';
  }
}
