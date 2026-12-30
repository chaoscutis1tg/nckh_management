export const DISBURSEMENT_STATUS_META = {
  cho_duyet: {
    label: 'Chờ duyệt chi',
    shortLabel: 'Chờ duyệt',
    variant: 'warning',
    step: 1,
  },
  da_duyet: {
    label: 'Đã duyệt – Chờ giải ngân',
    shortLabel: 'Đã duyệt chi',
    variant: 'indigo',
    step: 2,
  },
  cho_xac_nhan: {
    label: 'Đã giải ngân – Chờ GV/SV xác nhận',
    shortLabel: 'Chờ GV/SV xác nhận',
    variant: 'warning',
    step: 3,
  },
  da_chi_tra: {
    label: 'Đã chi trả (Xác nhận 2 phía)',
    shortLabel: 'Đã chi trả (2 phía)',
    variant: 'success',
    step: 4,
  },
  tu_choi: {
    label: 'Từ chối / Cần bổ sung',
    shortLabel: 'Từ chối',
    variant: 'danger',
    step: 0,
  },
};

export const PROJECT_PAYMENT_STATUS_META = {
  khong_kinh_phi: { label: 'Không cấp KP', variant: 'neutral' },
  chua_chi: { label: 'Chưa giải ngân', variant: 'neutral' },
  cho_duyet_chi: { label: 'Có đơn chờ duyệt', variant: 'warning' },
  dang_giai_ngan: { label: 'Đang giải ngân', variant: 'indigo' },
  cho_xac_nhan: { label: 'Chờ GV/SV xác nhận', variant: 'warning' },
  da_chi_du: { label: 'Đã chi đủ 100%', variant: 'success' },
};

export const PAYMENT_STATUS_FILTER_OPTIONS = [
  { value: 'chua_chi', label: 'Chưa giải ngân (0%)' },
  { value: 'cho_duyet_chi', label: 'Đang có đơn chờ duyệt' },
  { value: 'cho_xac_nhan', label: 'Đã chi – Chờ GV/SV xác nhận' },
  { value: 'dang_giai_ngan', label: 'Đang giải ngân theo đợt' },
  { value: 'da_chi_du', label: 'Đã chi trả đủ 100%' },
  { value: 'khong_kinh_phi', label: 'Không cấp kinh phí' },
];

export const DISBURSEMENT_STATUS_OPTIONS = [
  { value: 'cho_duyet', label: 'Chờ phê duyệt đơn' },
  { value: 'da_duyet', label: 'Đã duyệt – Chờ chuyển tiền' },
  { value: 'cho_xac_nhan', label: 'Đã giải ngân – Chờ GV/SV xác nhận' },
  { value: 'da_chi_tra', label: 'Đã chi trả (Hoàn tất 2 phía)' },
  { value: 'tu_choi', label: 'Từ chối / Yêu cầu bổ sung' },
];

export const PROJECT_SORT_OPTIONS = [
  { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
  { value: 'newest', label: 'Ngày tạo mới nhất' },
  { value: 'budget_desc', label: 'Kinh phí: Cao → Thấp' },
  { value: 'budget_asc', label: 'Kinh phí: Thấp → Cao' },
  { value: 'disbursed_desc', label: 'Đã chi trả: Nhiều → Ít' },
  { value: 'deadline_asc', label: 'Hạn nghiệm thu gần nhất' },
  { value: 'code_asc', label: 'Mã đề tài (A → Z)' },
];

export const DISBURSEMENT_SORT_OPTIONS = [
  { value: 'newest', label: 'Đơn lập mới nhất' },
  { value: 'amount_desc', label: 'Số tiền: Cao → Thấp' },
  { value: 'amount_asc', label: 'Số tiền: Thấp → Cao' },
  { value: 'installment_asc', label: 'Thứ tự Đợt 1 → Đợt cuối' },
];

export const PAYMENT_METHOD_OPTIONS = [
  { value: 'chuyen_khoan', label: 'Chuyển khoản ngân hàng' },
  { value: 'tien_mat', label: 'Tiền mặt tại Phòng Tài chính' },
];

export const INSTALLMENT_PRESETS = [
  { no: 1, label: 'Đợt 1 – Tạm ứng mở đề tài', pct: 20 },
  { no: 2, label: 'Đợt 2 – Kinh phí triển khai giữa kỳ', pct: 30 },
  { no: 3, label: 'Đợt 3 – Quyết toán nghiệm thu đề tài', pct: 50 },
];

function stripVN(str = '') {
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function checkUserParticipatesInProject(project, user) {
  if (!project || !user) return false;
  const uid = user.personId ? String(user.personId) : '';
  const uName = stripVN(user.fullName || '');

  const members = [
    ...(Array.isArray(project.members) ? project.members : []),
    ...(Array.isArray(project.supervisors) ? project.supervisors : []),
  ];

  return members.some((m) => {
    if (uid && m?.personId && String(m.personId) === uid) return true;
    if (uName && m?.fullName && stripVN(m.fullName) === uName) return true;
    return false;
  });
}
