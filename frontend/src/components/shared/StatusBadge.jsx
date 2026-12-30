import { Badge } from '../ui/Badge.jsx';

const STATUS_MAP = {
  // Đề tài KHCN & SV (M04, M05)
  de_xuat: { label: 'Đề xuất', variant: 'neutral' },
  thuyet_minh: { label: 'Thuyết minh', variant: 'indigo' },
  dang_thuc_hien: { label: 'Đang thực hiện', variant: 'indigo' },
  da_nghiem_thu: { label: 'Đã nghiệm thu', variant: 'success' },
  tam_dung: { label: 'Tạm dừng', variant: 'warning' },
  huy_bo: { label: 'Hủy bỏ', variant: 'danger' },

  // Tài liệu giảng dạy (M07)
  dang_bien_soan: { label: 'Đang biên soạn', variant: 'indigo' },
  cho_nghiem_thu: { label: 'Chờ nghiệm thu', variant: 'warning' },
  da_xuat_ban: { label: 'Đã xuất bản', variant: 'success' },

  // Sở hữu trí tuệ (M08 - F05)
  da_nop_don: { label: 'Đã nộp đơn', variant: 'neutral' },
  chap_nhan_hop_le: { label: 'Chấp nhận đơn hợp lệ', variant: 'indigo' },
  tham_dinh_noi_dung: { label: 'Thẩm định nội dung', variant: 'warning' },
  da_cap_bang: { label: 'Đã cấp văn bằng', variant: 'success' },
  tu_choi_huy: { label: 'Từ chối / Hủy', variant: 'danger' },

  // Triển lãm & Hội thảo (M08 - F06)
  ke_hoach: { label: 'Theo kế hoạch', variant: 'neutral' },
  dang_dien_ra: { label: 'Đang diễn ra', variant: 'indigo' },
  da_ket_thuc: { label: 'Đã kết thúc', variant: 'success' },

  // Nhóm nghiên cứu (M09 - F08)
  dang_hoat_dong: { label: 'Đang hoạt động', variant: 'success' },
  ngung_hoat_dong: { label: 'Ngừng hoạt động', variant: 'neutral' },

  // Quản lý văn bản (M10 - F09)
  con_hieu_luc: { label: 'Còn hiệu lực', variant: 'success' },
  chua_hieu_luc: { label: 'Chưa hiệu lực', variant: 'indigo' },
  het_hieu_luc: { label: 'Hết hiệu lực', variant: 'neutral' },
  bi_thay_the: { label: 'Đã bị thay thế', variant: 'warning' },

  // Chung
  active: { label: 'Đang hoạt động', variant: 'success' },
  inactive: { label: 'Ngừng sử dụng', variant: 'neutral' },
};

export function StatusBadge({ status, customLabel }) {
  const cfg = STATUS_MAP[status] || { label: customLabel || status || '—', variant: 'neutral' };
  return <Badge variant={cfg.variant}>{customLabel || cfg.label}</Badge>;
}
