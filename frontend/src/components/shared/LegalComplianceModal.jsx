import { useState } from 'react';
import {
  Award,
  BookOpenCheck,
  FileCheck2,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

const LEGAL_TABS = [
  {
    key: 'privacy',
    label: 'Bảo vệ Dữ liệu Cá nhân',
    badge: 'NĐ 13/2023/NĐ-CP',
    icon: ShieldCheck,
  },
  {
    key: 'integrity',
    label: 'Liêm chính & Đạo đức KH',
    badge: 'Quy chế KHCN',
    icon: BookOpenCheck,
  },
  {
    key: 'ip',
    label: 'Sở hữu Trí tuệ & Bản quyền',
    badge: 'Luật SHTT',
    icon: Award,
  },
  {
    key: 'admin',
    label: 'Thể thức & Tài chính KHCN',
    badge: 'NĐ 30/2020 & TT 03/2023',
    icon: FileCheck2,
  },
];

/**
 * Hộp thoại Quy định Pháp lý, Bảo vệ Dữ liệu Cá nhân (Nghị định 13/2023/NĐ-CP) & Liêm chính Học thuật
 * dành cho môi trường vận hành chính thức (Production) tại Trường Đại học Victoria Hòa Bình.
 */
export function LegalComplianceModal({ open, onClose, initialTab = 'privacy' }) {
  const [tab, setTab] = useState(initialTab);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Quy định Pháp lý, Bảo vệ Dữ liệu Cá nhân & Liêm chính Học thuật"
      description="Căn cứ pháp lý vận hành Hệ thống Quản lý Nghiên cứu Khoa học – Trường Đại học Victoria Hòa Bình (Phòng Quản lý Khoa học và Xuất bản)."
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>Áp dụng thống nhất cho Cán bộ quản lý, Giảng viên, Chuyên gia và Sinh viên toàn trường</span>
          </span>
          <Button size="sm" onClick={onClose}>
            Đã hiểu &amp; Đồng ý
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs sm:text-[13px] leading-relaxed">
        <div
          role="tablist"
          aria-label="Danh mục quy định pháp lý"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2"
        >
          {LEGAL_TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.key)}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : 'bg-surface-subtle text-foreground border-border hover:border-primary/35'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-primary'}`} />
                  <span className="font-bold text-xs truncate">{item.label}</span>
                </div>
                <span
                  className={`inline-block mt-1 px-1.5 py-0.2 rounded text-[10px] font-mono font-semibold ${
                    active ? 'bg-white/18 text-indigo-100' : 'bg-card text-primary border border-border'
                  }`}
                >
                  {item.badge}
                </span>
              </button>
            );
          })}
        </div>

        {tab === 'privacy' && (
          <div className="p-4 rounded-2xl border border-border bg-surface-subtle/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-heading">
                1. Chính sách Bảo vệ Dữ liệu Cá nhân (Tuân thủ Nghị định 13/2023/NĐ-CP &amp; Luật An ninh mạng)
              </h3>
              <Badge variant="success">Mã hóa phiên HttpOnly JWT</Badge>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-foreground">
              <li>
                <strong>Mục đích thu thập &amp; xử lý dữ liệu:</strong> Dữ liệu nhân sự và sinh viên chỉ được sử dụng phục vụ quản lý nhiệm vụ KH&amp;CN, xét duyệt thuyết minh, đối soát giải ngân kinh phí, quy đổi giờ chuẩn giảng viên và tổng hợp báo cáo thống kê trình Ban Giám hiệu, Bộ GD&amp;ĐT và Sở KH&amp;CN.
              </li>
              <li>
                <strong>Phân tách &amp; che giấu dữ liệu nhạy cảm:</strong> Hệ thống áp dụng kiểm soát truy cập theo vai trò và đơn vị (RBAC). Thông tin kinh phí cá nhân, tài khoản thụ hưởng, hợp đồng chuyên gia và ghi chú xung đột lợi ích tự động được ẩn đối với người dùng không trực tiếp tham gia đề tài.
              </li>
              <li>
                <strong>Quyền của Chủ thể dữ liệu:</strong> Giảng viên và Sinh viên có quyền xem, cập nhật thông tin liên hệ/định danh học thuật (ORCID, Scopus, Google Scholar), đổi mật khẩu bảo mật, kiểm tra phiên đăng nhập và yêu cầu Phòng QLKH&amp;XB đính chính hồ sơ nhân sự khi có thay đổi.
              </li>
              <li>
                <strong>Lưu trữ &amp; Sao lưu an toàn:</strong> Hồ sơ nghiệp vụ áp dụng cơ chế lưu trữ xóa mềm bảo toàn lịch sử kiểm định, sao lưu tự động hằng đêm lúc 00:00 (giữ 05 bản xoay vòng nội bộ, không phát tán ra bên ngoài).
              </li>
            </ul>
          </div>
        )}

        {tab === 'integrity' && (
          <div className="p-4 rounded-2xl border border-border bg-surface-subtle/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-heading">
                2. Cam kết Liêm chính Học thuật, Chống Đạo văn &amp; Đạo đức Nghiên cứu
              </h3>
              <Badge variant="indigo">Kiểm soát xung đột Hội đồng</Badge>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-foreground">
              <li>
                <strong>Trung thực khoa học:</strong> Chủ nhiệm đề tài, tác giả bài báo/giáo trình và nhóm Sinh viên NCKH chịu trách nhiệm pháp lý về tính trung thực của số liệu khảo sát, kết quả thực nghiệm, trích dẫn nguồn tài liệu tham khảo và không sao chép/đạo văn dưới mọi hình thức.
              </li>
              <li>
                <strong>Đạo đức nghiên cứu chuyên ngành:</strong> Các nghiên cứu liên quan đến con người, khảo sát bệnh nhân hoặc thử nghiệm dược liệu/y sinh (khối ngành Sức khỏe – Khoa Y Dược) bắt buộc tuân thủ quy trình thẩm định Đạo đức trong nghiên cứu y sinh học và ẩn danh thông tin người tham gia.
              </li>
              <li>
                <strong>Phòng chống xung đột lợi ích:</strong> Hệ thống tự động phát hiện và cảnh báo khi thành viên Hội đồng đánh giá nghiệm thu trùng với Chủ nhiệm, thành viên thực hiện hoặc Giảng viên hướng dẫn của đề tài.
              </li>
            </ul>
          </div>
        )}

        {tab === 'ip' && (
          <div className="p-4 rounded-2xl border border-border bg-surface-subtle/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-heading">
                3. Quyền Sở hữu Trí tuệ, Bản quyền Học liệu &amp; Chuyển giao Công nghệ
              </h3>
              <Badge variant="warning">Luật KH&amp;CN · Luật SHTT</Badge>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-foreground">
              <li>
                <strong>Quyền nhân thân &amp; Quyền tài sản:</strong> Nhóm tác giả giữ quyền nhân thân đối với công trình khoa học, sáng chế, phần mềm và giáo trình. Đối với nhiệm vụ sử dụng ngân sách Trường ĐH Victoria Hòa Bình, Nhà trường là Chủ sở hữu hoặc Đồng chủ sở hữu theo tỷ lệ đóng góp ghi trong Hợp đồng NCKH.
              </li>
              <li>
                <strong>Hợp tác &amp; Vốn đối ứng:</strong> Đối với đề tài có kinh phí đối ứng từ Doanh nghiệp / Bệnh viện / Địa phương, quyền khai thác ứng dụng và chuyển giao sản phẩm Dạng III được thực hiện theo thỏa thuận hợp tác và Biên bản bàn giao lưu trên hệ thống.
              </li>
              <li>
                <strong>Tài liệu &amp; Đa phương tiện đính kèm:</strong> Người tải tệp hoặc dẫn liên kết đám mây (Google Drive, OneDrive, YouTube, GitHub) cam kết có quyền sử dụng hợp pháp đối với tư liệu đã đăng tải.
              </li>
            </ul>
          </div>
        )}

        {tab === 'admin' && (
          <div className="p-4 rounded-2xl border border-border bg-surface-subtle/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-heading">
                4. Chuẩn Thể thức Văn bản Hành chính &amp; Nguyên tắc Quyết toán Tài chính
              </h3>
              <Badge variant="success">Đối soát 2 phía &amp; Khóa sổ</Badge>
            </div>
            <ul className="list-disc pl-5 space-y-2 text-foreground">
              <li>
                <strong>Thể thức văn bản nhà nước:</strong> Mọi biểu mẫu xuất từ hệ thống (Báo cáo thống kê Excel/Word/PDF, Quyết định giao/nghiệm thu, Hợp đồng NCKH, Biên bản thanh lý, Giấy chứng nhận) tuân thủ thể thức Quốc hiệu – Tiêu ngữ theo <strong>Nghị định 30/2020/NĐ-CP</strong> và tích hợp Mã QR xác thực định danh hồ sơ.
              </li>
              <li>
                <strong>Giải ngân đối soát 2 phía:</strong> Mọi đợt chi trả kinh phí đề tài chỉ hoàn tất khi có xác nhận chuyển tiền của Phòng QLKH&amp;XB (Phía 1) và xác nhận thực nhận đúng số tiền của Chủ nhiệm đề tài / Sinh viên chủ nhiệm (Phía 2), tuân thủ dự toán theo <strong>Thông tư 03/2023/TT-BTC</strong>.
              </li>
              <li>
                <strong>Khóa bảo toàn sau quyết toán &amp; chốt giờ:</strong> Hồ sơ đã nghiệm thu và giải ngân đủ 100% hoặc đã đưa vào bảng chốt giờ NCKH chính thức sẽ tự động khóa chống sửa đổi/xóa trái phép nhằm bảo đảm tính toàn vẹn kiểm toán.
              </li>
            </ul>
          </div>
        )}
      </div>
    </Modal>
  );
}
