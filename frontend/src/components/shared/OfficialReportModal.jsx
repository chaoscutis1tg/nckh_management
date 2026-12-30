import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileDown, FileText, Printer, SlidersHorizontal } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Select } from '../ui/Select.jsx';
import { Spinner } from '../ui/Spinner.jsx';
import { Textarea } from '../ui/Textarea.jsx';
import { formatCurrencyVND, formatDateVN, formatPersonWithDegree } from '../../lib/formatters.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { catalogsApi } from '../../features/catalogs/api/catalogs.api.js';
import { systemOverviewApi } from '../../features/dashboard/api/system.api.js';

const REPORT_SCOPE_OPTIONS = [
  { value: 'executive', label: 'Báo cáo Tổng kết KHCN toàn diện (Trình Ban Giám hiệu / Bộ / Sở)' },
  { value: 'M11', label: 'Báo cáo Tổng hợp Khối lượng & Giờ chuẩn NCKH Giảng viên (M11)' },
  { value: 'M04', label: 'Báo cáo Danh mục Đề tài & Nhiệm vụ KHCN các cấp (M04)' },
  { value: 'M05', label: 'Báo cáo Tổng hợp Hoạt động NCKH & Khởi nghiệp Sinh viên (M05)' },
  { value: 'M06', label: 'Báo cáo Danh mục Công bố Khoa học – Tạp chí & Kỷ yếu (M06)' },
  { value: 'M07', label: 'Báo cáo Danh mục Giáo trình, Học liệu số & Sách xuất bản (M07)' },
  { value: 'M08', label: 'Báo cáo Sở hữu Trí tuệ, Triển lãm & Hội thảo Khoa học (M08)' },
  { value: 'M09', label: 'Báo cáo Hoạt động các Nhóm Nghiên cứu Tiềm năng & Nhóm Mạnh (M09)' },
  { value: 'M03', label: 'Báo cáo Đội ngũ Giảng viên, Chuyên gia & Sinh viên NCKH (M03)' },
  { value: 'M10', label: 'Báo cáo Danh mục Văn bản Quản lý Khoa học & Công nghệ (M10)' },
];

const ACADEMIC_YEAR_OPTIONS = [
  { value: '2026-2027', label: 'Năm học 2026–2027' },
  { value: '2025-2026', label: 'Năm học 2025–2026' },
  { value: '2024-2025', label: 'Năm học 2024–2025' },
  { value: '2023-2024', label: 'Năm học 2023–2024' },
  { value: '2022-2023', label: 'Năm học 2022–2023' },
];

const REPORT_SUBJECT_BY_SCOPE = {
  executive: 'Kết quả hoạt động Khoa học, Công nghệ và Đổi mới sáng tạo',
  M11: 'Tổng hợp khối lượng và kết quả quy đổi giờ chuẩn Nghiên cứu khoa học',
  M04: 'Tình hình triển khai và nghiệm thu Đề tài, Nhiệm vụ Khoa học và Công nghệ',
  M05: 'Kết quả hoạt động Nghiên cứu khoa học và Khởi nghiệp đổi mới sáng tạo của Sinh viên',
  M06: 'Kết quả Công bố khoa học trên Tạp chí và Kỷ yếu Hội thảo trong nước, quốc tế',
  M07: 'Kết quả biên soạn, nghiệm thu Giáo trình, Bài giảng, Học liệu số và Sách chuyên khảo',
  M08: 'Kết quả đăng ký Sở hữu trí tuệ và tổ chức Triển lãm, Hội thảo Khoa học Công nghệ',
  M09: 'Tình hình tổ chức và hoạt động của các Nhóm nghiên cứu tiềm năng và Nhóm nghiên cứu mạnh',
  M03: 'Thống kê đội ngũ Giảng viên, Chuyên gia và Sinh viên tham gia Nghiên cứu khoa học',
  M10: 'Tổng hợp hệ thống Văn bản quy phạm và Quản lý hoạt động Khoa học Công nghệ',
};

const PROJECT_STATUS_TEXT = {
  de_xuat: 'Đề xuất',
  thuyet_minh: 'Thuyết minh',
  dang_thuc_hien: 'Đang thực hiện',
  tam_dung: 'Tạm dừng',
  huy_bo: 'Hủy bỏ',
  da_nghiem_thu: 'Đã nghiệm thu',
};

const MATERIAL_TYPE_TEXT = {
  giao_trinh: 'Giáo trình',
  bai_giang: 'Bài giảng',
  chuyen_khao: 'Sách chuyên khảo',
  tham_khao: 'Sách tham khảo',
  hoc_lieu_so: 'Học liệu số',
  de_cuong_hoc_phan: 'Tài liệu đào tạo',
};

function buildVietnameseDateParts() {
  const now = new Date();
  return {
    day: String(now.getDate()).padStart(2, '0'),
    month: String(now.getMonth() + 1).padStart(2, '0'),
    year: String(now.getFullYear()),
  };
}

/**
 * Bao gói HTML chuẩn Nghị định 30/2020/NĐ-CP tương thích cả Trình in PDF A4 của trình duyệt lẫn Microsoft Word (.doc Print View).
 */
function buildAdministrativeDocHtml(docTitle, innerHtml, landscape = false) {
  const pageSize = landscape ? '297mm 210mm' : '210mm 297mm';
  const pageOrientation = landscape ? 'landscape' : 'portrait';
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40" lang="vi">
<head>
<meta charset="utf-8" />
<title>${docTitle}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page {
    size: A4 ${pageOrientation};
    margin: 20mm 15mm 20mm 25mm;
  }
  @page WordSection1 {
    size: ${pageSize};
    mso-page-orientation: ${pageOrientation};
    margin: 20mm 15mm 20mm 25mm;
  }
  div.WordSection1 { page: WordSection1; }
  body {
    font-family: "Times New Roman", Times, serif;
    font-size: 13pt;
    color: #000000;
    line-height: 1.45;
    margin: 0;
    padding: 0;
  }
  p { margin: 4pt 0; }
  table { border-collapse: collapse; width: 100%; }
  .gov-header td { border: none; vertical-align: top; text-align: center; padding: 0 4pt; }
  .org-parent { font-size: 12pt; text-transform: uppercase; margin: 0; }
  .org-dept { font-size: 12pt; font-weight: bold; text-transform: uppercase; margin: 2pt 0 0; }
  .gov-country { font-size: 12.5pt; font-weight: bold; text-transform: uppercase; margin: 0; }
  .gov-motto { font-size: 13pt; font-weight: bold; margin: 2pt 0 0; }
  .line-short { width: 36%; height: 1px; background: #000; border-top: 1pt solid #000; margin: 3pt auto 6pt; }
  .line-motto { width: 56%; height: 1px; background: #000; border-top: 1pt solid #000; margin: 3pt auto 6pt; }
  .doc-no { font-size: 12pt; margin-top: 4pt; }
  .doc-date { font-size: 12pt; font-style: italic; margin-top: 4pt; }
  .report-heading { text-align: center; font-size: 15pt; font-weight: bold; text-transform: uppercase; margin: 16pt 0 3pt; }
  .report-subject { text-align: center; font-size: 13pt; font-weight: bold; margin: 0 0 12pt; }
  .kinh-gui { text-align: center; font-size: 13pt; margin: 6pt 0 14pt; }
  .section-title { font-size: 13pt; font-weight: bold; text-transform: uppercase; margin: 14pt 0 6pt; }
  .intro-text { text-align: justify; text-indent: 24pt; margin-bottom: 8pt; }
  table.report-table { width: 100%; border-collapse: collapse; margin: 6pt 0 12pt; font-size: 11pt; }
  table.report-table th, table.report-table td {
    border: 1pt solid #000000;
    padding: 5pt 6pt;
    vertical-align: middle;
  }
  table.report-table th {
    background-color: #EEF1FB;
    font-weight: bold;
    text-align: center;
  }
  .text-center { text-align: center; }
  .text-right { text-align: right; }
  .font-bold { font-weight: bold; }
  .total-row td { font-weight: bold; background-color: #F8FAFC; }
  .sign-block { width: 100%; margin-top: 18pt; page-break-inside: avoid; }
  .sign-block td { border: none; vertical-align: top; padding: 4pt; }
  .noi-nhan { font-size: 11pt; text-align: left; }
  .sign-col { text-align: center; font-size: 12pt; }
  .sign-role { font-weight: bold; text-transform: uppercase; }
  .sign-note { font-style: italic; font-size: 11pt; }
  .sign-space { height: 58pt; }
  .sign-name { font-weight: bold; }
</style>
</head>
<body>
<div class="WordSection1">
${innerHtml}
</div>
</body>
</html>`;
}

export function OfficialReportModal({
  open,
  onClose,
  initialScope = 'executive',
  initialAcademicYear = '2026-2027',
  initialUnitId = '',
}) {
  const user = useAuthStore((s) => s.user);
  const canViewBudget = useAuthStore((s) => s.canViewBudget());
  const isFacultyLeader = user?.role === 'faculty_leader';
  const printRef = useRef(null);

  const [scope, setScope] = useState(initialScope);
  const [academicYear, setAcademicYear] = useState(initialAcademicYear);
  const [unitId, setUnitId] = useState(initialUnitId);
  const [showConfig, setShowConfig] = useState(true);

  const todayParts = buildVietnameseDateParts();
  const [docNumber, setDocNumber] = useState('08/BC-VHB-QLKH');
  const [recipient, setRecipient] = useState(
    'Ban Giám hiệu Trường Đại học Victoria Hòa Bình'
  );
  const [locationText, setLocationText] = useState('Hòa Bình');
  const [dateClause, setDateClause] = useState(
    `ngày ${todayParts.day} tháng ${todayParts.month} năm ${todayParts.year}`
  );
  const [reporterSigner, setReporterSigner] = useState(user?.fullName || '');
  const [reviewerTitle, setReviewerTitle] = useState('TRƯỞNG PHÒNG QLKH&XB');
  const [reviewerSigner, setReviewerSigner] = useState('');
  const [approverTitle, setApproverTitle] = useState('HIỆU TRƯỞNG');
  const [approverSigner, setApproverSigner] = useState('');
  const [remarks, setRemarks] = useState(
    'Hoạt động nghiên cứu khoa học, biên soạn học liệu và đổi mới sáng tạo trong kỳ báo cáo được triển khai đúng tiến độ, bám sát quy chế và chiến lược phát triển khoa học công nghệ của Nhà trường. Hồ sơ minh chứng và kết quả hội đồng nghiệm thu đã được cập nhật, số hóa đầy đủ trên Hệ thống Quản lý NCKH tập trung.'
  );
  const [proposals, setProposals] = useState(
    'Kính đề nghị Ban Giám hiệu xem xét phê duyệt kết quả tổng hợp khối lượng NCKH làm căn cứ thanh quyết toán giờ chuẩn năm học, đồng thời ưu tiên bố trí kinh phí hỗ trợ các nhóm nghiên cứu tiềm năng và công bố quốc tế trong giai đoạn tiếp theo.'
  );

  useEffect(() => {
    if (open) {
      setScope(initialScope || 'executive');
      setAcademicYear(initialAcademicYear || '2026-2027');
      setUnitId(isFacultyLeader ? user?.unitId || '' : initialUnitId || '');
      if (user?.fullName) setReporterSigner(user.fullName);
    }
  }, [open, initialScope, initialAcademicYear, initialUnitId, isFacultyLeader, user]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    enabled: open && !isFacultyLeader,
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const reportQuery = useQuery({
    queryKey: ['system', 'official-report', { scope, academicYear, unitId }],
    enabled: open,
    queryFn: () =>
      systemOverviewApi.getOfficialReport({
        scope,
        academicYear,
        unitId: unitId || undefined,
      }),
  });

  const payload = reportQuery.data?.data;
  const meta = payload?.meta || {};
  const stats = payload?.overviewStats || {};
  const ds = payload?.datasets || {};

  useEffect(() => {
    if (meta.documentSuffix) {
      setDocNumber((prev) => {
        const numPart = prev.split('/')[0] || '08';
        return `${numPart}/${meta.documentSuffix}`;
      });
    }
    if (meta.unit) {
      setReviewerTitle(`TRƯỞNG ${meta.unit.name.toUpperCase()}`);
    } else {
      setReviewerTitle('TRƯỞNG PHÒNG QLKH&XB');
    }
  }, [meta.documentSuffix, meta.unit]);

  const unitOptions = (unitsQuery.data?.data || []).map((u) => ({
    value: u._id,
    label: `${u.code} – ${u.name}`,
  }));

  const issuingDept = meta.issuingDept || 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN';
  const subjectLine = `${REPORT_SUBJECT_BY_SCOPE[scope] || REPORT_SUBJECT_BY_SCOPE.executive} (${academicYear})`;
  const useLandscape = ['M04', 'M05', 'M06', 'M07', 'M11'].includes(scope);

  const handlePrintPdf = () => {
    if (!printRef.current) return;
    const html = buildAdministrativeDocHtml(
      `Bao_Cao_Hanh_Chinh_NCKH_VHB_${scope}_${academicYear}`,
      printRef.current.innerHTML,
      useLandscape
    );
    const win = window.open('', '_blank', 'width=1080,height=860');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 280);
  };

  const handleDownloadWord = () => {
    if (!printRef.current) return;
    const html = buildAdministrativeDocHtml(
      `Bao_Cao_Hanh_Chinh_NCKH_VHB_${scope}_${academicYear}`,
      printRef.current.innerHTML,
      useLandscape
    );
    const blob = new Blob(['\ufeff', html], {
      type: 'application/msword;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bao_Cao_NCKH_VHB_${scope}_${academicYear}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const showSection = (code) => scope === 'executive' || scope === code;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Biểu mẫu Báo cáo Hành chính Trình Cấp trên (Chuẩn Nghị định 30/2020/NĐ-CP)"
      description="Đầy đủ Quốc hiệu – Tiêu ngữ, Số ký hiệu văn bản, Kính gửi, Bảng số liệu tổng hợp và Khối chữ ký phê duyệt để xuất Word (.doc) hoặc In / Lưu PDF khổ A4."
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={SlidersHorizontal}
            onClick={() => setShowConfig((v) => !v)}
          >
            {showConfig ? 'Ẩn khung tùy chỉnh văn bản' : 'Hiện khung tùy chỉnh văn bản'}
          </Button>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              Đóng
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={FileDown}
              disabled={reportQuery.isLoading || !payload}
              onClick={handleDownloadWord}
            >
              Tải tệp Word (.doc)
            </Button>
            <Button
              variant="primary"
              size="sm"
              leftIcon={Printer}
              disabled={reportQuery.isLoading || !payload}
              onClick={handlePrintPdf}
            >
              In / Lưu PDF (A4)
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Khung tùy chỉnh thông tin văn bản trước khi xuất trình cấp trên */}
        {showConfig && (
          <div className="rounded-xl bg-[#F6F8FE] border border-[#DCE3F9] p-4 space-y-3.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <FileText className="w-4 h-4" />
              <span>Thông tin thể thức văn bản trình nộp Cấp trên</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Select
                label="Loại biểu mẫu báo cáo"
                value={scope}
                options={REPORT_SCOPE_OPTIONS}
                onChange={(e) => setScope(e.target.value)}
              />
              <Select
                label="Năm học báo cáo"
                value={academicYear}
                options={ACADEMIC_YEAR_OPTIONS}
                onChange={(e) => setAcademicYear(e.target.value)}
              />
              {!isFacultyLeader ? (
                <Select
                  label="Phạm vi Đơn vị (Khoa / Viện)"
                  placeholder="Toàn Trường ĐH Victoria Hòa Bình"
                  value={unitId}
                  options={unitOptions}
                  onChange={(e) => setUnitId(e.target.value)}
                />
              ) : (
                <Input
                  label="Đơn vị lập báo cáo"
                  value={meta.unit?.name || 'Đơn vị trực thuộc'}
                  disabled
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Input
                label="Số & Ký hiệu văn bản"
                value={docNumber}
                onChange={(e) => setDocNumber(e.target.value)}
                placeholder="VD: 08/BC-VHB-QLKH"
              />
              <div className="sm:col-span-2">
                <Input
                  label="Kính gửi (Cơ quan / Cấp trên nhận báo cáo)"
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder="VD: Ban Giám hiệu Trường Đại học Victoria Hòa Bình"
                />
              </div>
              <Input
                label="Địa danh & Ngày ký"
                value={`${locationText}, ${dateClause}`}
                onChange={(e) => {
                  const parts = e.target.value.split(',');
                  if (parts.length >= 2) {
                    setLocationText(parts[0].trim());
                    setDateClause(parts.slice(1).join(',').trim());
                  } else {
                    setDateClause(e.target.value);
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Input
                label="Người lập báo cáo (Cột ký 1)"
                value={reporterSigner}
                onChange={(e) => setReporterSigner(e.target.value)}
              />
              <Input
                label={`Họ tên ${reviewerTitle} (Cột ký 2)`}
                value={reviewerSigner}
                onChange={(e) => setReviewerSigner(e.target.value)}
                placeholder="Để trống nếu ký tay sau khi in"
              />
              <Input
                label="Chức danh cấp phê duyệt (Cột ký 3)"
                value={approverTitle}
                onChange={(e) => setApproverTitle(e.target.value)}
                placeholder="VD: HIỆU TRƯỞNG / KT. HIỆU TRƯỞNG"
              />
              <Input
                label="Họ tên lãnh đạo phê duyệt"
                value={approverSigner}
                onChange={(e) => setApproverSigner(e.target.value)}
                placeholder="Để trống nếu trình ký sau"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Textarea
                label="Nhận xét, đánh giá chung"
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
              />
              <Textarea
                label="Kiến nghị, đề xuất trình Cấp trên"
                rows={2}
                value={proposals}
                onChange={(e) => setProposals(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Bản xem trước Trang giấy A4 chuẩn hành chính Nhà nước */}
        {reportQuery.isLoading ? (
          <div className="py-16 flex justify-center text-primary">
            <Spinner size="lg" />
          </div>
        ) : !payload ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Không thể tải số liệu báo cáo hành chính.
          </p>
        ) : (
          <div className="vhb-a4-paper rounded-xl border border-slate-300 bg-white shadow-inner p-6 sm:p-9 overflow-x-auto">
            <div
              ref={printRef}
              style={{ fontFamily: '"Times New Roman", Times, serif' }}
              className="text-[13.5px] leading-relaxed text-black space-y-4 min-w-[680px]"
            >
              {/* QUỐC HIỆU - TIÊU NGỮ & CƠ QUAN BAN HÀNH CHUẨN NGHỊ ĐỊNH 30/2020/NĐ-CP */}
              <table className="gov-header w-full border-collapse">
                <tbody>
                  <tr>
                    <td className="w-[44%] text-center align-top">
                      <p className="org-parent uppercase text-[13px]">
                        TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH
                      </p>
                      <p className="org-dept uppercase font-bold text-[13px] mt-0.5">
                        {issuingDept}
                      </p>
                      <div className="line-short w-28 border-t border-black mx-auto my-1" />
                      <p className="doc-no text-[12.5px] mt-1">Số: {docNumber}</p>
                    </td>
                    <td className="w-[56%] text-center align-top">
                      <p className="gov-country uppercase font-bold text-[13.5px]">
                        CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
                      </p>
                      <p className="gov-motto font-bold text-[14px] mt-0.5">
                        Độc lập - Tự do - Hạnh phúc
                      </p>
                      <div className="line-motto w-44 border-t border-black mx-auto my-1" />
                      <p className="doc-date italic text-[12.5px] mt-1">
                        {locationText}, {dateClause}
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* TÊN LOẠI VĂN BẢN & KÍNH GỬI */}
              <div className="text-center pt-3 pb-1">
                <p className="report-heading text-lg font-bold uppercase tracking-wide">
                  BÁO CÁO
                </p>
                <p className="report-subject font-bold text-[14.5px] mt-0.5">{subjectLine}</p>
                <p className="kinh-gui text-[14px] mt-3">
                  <strong>Kính gửi:</strong> {recipient}
                </p>
              </div>

              <p className="intro-text text-justify indent-8">
                Thực hiện kế hoạch công tác Khoa học, Công nghệ và Xuất bản năm học{' '}
                <strong>{academicYear}</strong> của Trường Đại học Victoria Hòa Bình,{' '}
                <strong>
                  {meta.unit ? meta.unit.name : 'Phòng Quản lý Khoa học và Xuất bản'}
                </strong>{' '}
                trân trọng tổng hợp và báo cáo kết quả thực hiện cụ thể như sau:
              </p>

              {/* PHẦN I: BẢNG TỔNG HỢP CHỈ TIÊU KHCN */}
              <div>
                <p className="section-title font-bold uppercase mt-3 mb-1.5">
                  I. TỔNG HỢP SỐ LIỆU KẾT QUẢ THỰC HIỆN
                </p>
                <table className="report-table w-full border-collapse border border-black text-[12.5px]">
                  <thead>
                    <tr className="bg-[#EEF1FB]">
                      <th className="border border-black px-2.5 py-1.5 w-12 text-center">TT</th>
                      <th className="border border-black px-2.5 py-1.5">
                        Chỉ tiêu / Lĩnh vực thống kê Khoa học &amp; Công nghệ
                      </th>
                      <th className="border border-black px-2.5 py-1.5 w-28 text-center">
                        Đơn vị tính
                      </th>
                      <th className="border border-black px-2.5 py-1.5 w-28 text-center">
                        Số lượng
                      </th>
                      <th className="border border-black px-2.5 py-1.5 w-52">
                        Chi tiết kết quả ghi nhận
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">1</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Đề tài &amp; Nhiệm vụ KHCN các cấp (M04)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Đề tài</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {stats.projectsTotal ?? 0}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        Đã nghiệm thu: {stats.projectsCompleted ?? 0} đề tài
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">2</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Đề tài NCKH &amp; Dự án Khởi nghiệp Sinh viên (M05)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Đề tài SV</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {stats.studentProjectsTotal ?? 0}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        Đã nghiệm thu: {stats.studentProjectsCompleted ?? 0} đề tài
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">3</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Công bố khoa học trong nước &amp; quốc tế (M06)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Bài báo</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {stats.publicationsTotal ?? 0}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        {stats.journalsTotal ?? 0} Tạp chí · {stats.proceedingsTotal ?? 0} Kỷ yếu
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">4</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Giáo trình, Bài giảng, Học liệu số &amp; Sách xuất bản (M07)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Đầu sách</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {stats.teachingMaterialsTotal ?? 0}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        Phục vụ đào tạo &amp; tham khảo chuyên sâu
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">5</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Văn bằng Sở hữu trí tuệ &amp; Sự kiện Triển lãm/Hội thảo (M08)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Hồ sơ</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {(stats.ipAssetsTotal ?? 0) + (stats.eventsTotal ?? 0)}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        {stats.ipAssetsTotal ?? 0} SHTT · {stats.eventsTotal ?? 0} Triển lãm/Hội thảo
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-black px-2.5 py-1.5 text-center">6</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Nhóm Nghiên cứu tiềm năng &amp; Nhóm mạnh (M09)
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Nhóm NC</td>
                      <td className="border border-black px-2.5 py-1.5 text-center font-bold">
                        {stats.researchGroupsTotal ?? 0}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        Đội ngũ: {stats.lecturersTotal ?? 0} GV · {stats.expertsTotal ?? 0} Chuyên gia
                      </td>
                    </tr>
                    <tr className="total-row bg-slate-50 font-bold">
                      <td className="border border-black px-2.5 py-1.5 text-center">7</td>
                      <td className="border border-black px-2.5 py-1.5">
                        Tổng giờ chuẩn NCKH đã quy đổi &amp; chốt ({academicYear})
                      </td>
                      <td className="border border-black px-2.5 py-1.5 text-center">Giờ chuẩn</td>
                      <td className="border border-black px-2.5 py-1.5 text-center">
                        {Number(stats.totalConvertedHours || 0).toFixed(2)}
                      </td>
                      <td className="border border-black px-2.5 py-1.5">
                        {stats.convertedLecturers ?? 0} giảng viên ({Number(stats.totalConvertedPoints || 0).toFixed(2)} điểm)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* PHẦN II: DANH MỤC CHI TIẾT THEO PHẠM VI BÁO CÁO */}
              <div className="space-y-3">
                <p className="section-title font-bold uppercase mt-3 mb-1">
                  II. DANH MỤC CHI TIẾT HỒ SƠ &amp; KẾT QUẢ KHOA HỌC CÔNG NGHỆ
                </p>

                {/* Bảng Đề tài KHCN M04 */}
                {showSection('M04') && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      1. Danh mục Đề tài &amp; Nhiệm vụ KHCN ({ds.projects?.length || 0} hồ sơ)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-28">Mã đề tài</th>
                          <th className="border border-black px-2 py-1">Tên đề tài / Nhiệm vụ KHCN</th>
                          <th className="border border-black px-2 py-1 w-36">Chủ nhiệm / Đơn vị</th>
                          <th className="border border-black px-2 py-1 w-24">Cấp / Năm</th>
                          <th className="border border-black px-2 py-1 w-28">Trạng thái</th>
                          {canViewBudget && (
                            <th className="border border-black px-2 py-1 w-28">Kinh phí</th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.projects || []).length === 0 ? (
                          <tr>
                            <td
                              colSpan={canViewBudget ? 7 : 6}
                              className="border border-black px-3 py-2 text-center italic"
                            >
                              Chưa có hồ sơ đề tài phát sinh trong phạm vi báo cáo.
                            </td>
                          </tr>
                        ) : (
                          <>
                            {ds.projects.map((p, idx) => {
                              const leader = (p.members || []).find((m) => m.role === 'chu_nhiem');
                              return (
                                <tr key={p._id}>
                                  <td className="border border-black px-2 py-1 text-center">
                                    {idx + 1}
                                  </td>
                                  <td className="border border-black px-2 py-1 text-center">
                                    {p.code}
                                  </td>
                                  <td className="border border-black px-2 py-1">{p.titleVi}</td>
                                  <td className="border border-black px-2 py-1">
                                    {leader
                                      ? formatPersonWithDegree(
                                          leader.academicDegree,
                                          leader.fullName
                                        )
                                      : '—'}
                                    {p.unitId?.code ? ` (${p.unitId.code})` : ''}
                                  </td>
                                  <td className="border border-black px-2 py-1 text-center">
                                    {p.level} · {p.academicYear}
                                  </td>
                                  <td className="border border-black px-2 py-1 text-center">
                                    {PROJECT_STATUS_TEXT[p.status] || p.status}
                                    {p.councilEvaluation?.gradeLabel
                                      ? ` (${p.councilEvaluation.gradeLabel})`
                                      : ''}
                                  </td>
                                  {canViewBudget && (
                                    <td className="border border-black px-2 py-1 text-right">
                                      {formatCurrencyVND(p.budget)}
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                            {canViewBudget && (
                              <tr className="total-row bg-slate-50 font-bold">
                                <td
                                  colSpan={6}
                                  className="border border-black px-2 py-1 text-right"
                                >
                                  TỔNG KINH PHÍ ĐỀ TÀI KHCN ({ds.projects.length} đề tài)
                                </td>
                                <td className="border border-black px-2 py-1 text-right">
                                  {formatCurrencyVND(stats.totalProjectBudget || 0)}
                                </td>
                              </tr>
                            )}
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng NCKH Sinh viên M05 */}
                {scope === 'M05' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh mục Đề tài NCKH Sinh viên ({ds.studentProjects?.length || 0} đề tài)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-28">Mã đề tài SV</th>
                          <th className="border border-black px-2 py-1">Tên đề tài NCKH Sinh viên</th>
                          <th className="border border-black px-2 py-1 w-36">SV Chủ nhiệm</th>
                          <th className="border border-black px-2 py-1 w-36">GV Hướng dẫn</th>
                          <th className="border border-black px-2 py-1 w-24">Năm học</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.studentProjects || []).map((sp, idx) => {
                          const leader = (sp.members || []).find((m) => m.role === 'chu_nhiem');
                          return (
                            <tr key={sp._id}>
                              <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                              <td className="border border-black px-2 py-1 text-center">{sp.code}</td>
                              <td className="border border-black px-2 py-1">{sp.titleVi}</td>
                              <td className="border border-black px-2 py-1">
                                {leader?.fullName || '—'}
                              </td>
                              <td className="border border-black px-2 py-1">
                                {(sp.supervisors || []).map((s) => s.fullName).join(', ') || '—'}
                              </td>
                              <td className="border border-black px-2 py-1 text-center">
                                {sp.academicYear}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Công bố khoa học M06 */}
                {showSection('M06') && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      {scope === 'executive' ? '2. ' : ''}Danh mục Công bố Khoa học ({ds.publications?.length || 0} bài báo)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-24">Mã số</th>
                          <th className="border border-black px-2 py-1">Tên bài báo / Công trình</th>
                          <th className="border border-black px-2 py-1 w-36">Nhóm tác giả</th>
                          <th className="border border-black px-2 py-1 w-40">Tạp chí / Hội thảo</th>
                          <th className="border border-black px-2 py-1 w-16">Năm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.publications || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="border border-black px-3 py-2 text-center italic">
                              Chưa có bài báo công bố trong kỳ báo cáo.
                            </td>
                          </tr>
                        ) : (
                          ds.publications.map((pub, idx) => (
                            <tr key={pub._id}>
                              <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                              <td className="border border-black px-2 py-1 text-center">{pub.code}</td>
                              <td className="border border-black px-2 py-1">
                                {pub.title}
                                {pub.doi ? ` (DOI: ${pub.doi})` : ''}
                              </td>
                              <td className="border border-black px-2 py-1">
                                {(pub.authors || []).map((a) => a.fullName).join(', ')}
                              </td>
                              <td className="border border-black px-2 py-1">
                                {pub.journalName || pub.conferenceName || '—'}
                              </td>
                              <td className="border border-black px-2 py-1 text-center">
                                {pub.publishYear}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Giáo trình & Học liệu M07 */}
                {scope === 'M07' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh mục Giáo trình, Học liệu số &amp; Sách ({ds.teachingMaterials?.length || 0} hồ sơ)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-24">Mã số</th>
                          <th className="border border-black px-2 py-1">Tên tài liệu giảng dạy / Sách</th>
                          <th className="border border-black px-2 py-1 w-28">Loại hình</th>
                          <th className="border border-black px-2 py-1 w-36">Chủ biên / Biên soạn</th>
                          <th className="border border-black px-2 py-1 w-16">Năm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.teachingMaterials || []).map((tm, idx) => (
                          <tr key={tm._id}>
                            <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                            <td className="border border-black px-2 py-1 text-center">{tm.code}</td>
                            <td className="border border-black px-2 py-1">{tm.title}</td>
                            <td className="border border-black px-2 py-1 text-center">
                              {MATERIAL_TYPE_TEXT[tm.materialType] || tm.materialType}
                            </td>
                            <td className="border border-black px-2 py-1">
                              {(tm.members || []).map((m) => m.fullName).join(', ')}
                            </td>
                            <td className="border border-black px-2 py-1 text-center">
                              {tm.publishYear}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Sở hữu trí tuệ & Sự kiện M08 */}
                {scope === 'M08' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh mục Văn bằng Sở hữu trí tuệ &amp; Sự kiện KHCN (
                      {(ds.ipAssets?.length || 0) + (ds.events?.length || 0)} hồ sơ)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-28">Mã hồ sơ</th>
                          <th className="border border-black px-2 py-1">Tên tài sản SHTT / Sự kiện KHCN</th>
                          <th className="border border-black px-2 py-1 w-36">Tác giả / Đơn vị tổ chức</th>
                          <th className="border border-black px-2 py-1 w-20">Năm</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...(ds.ipAssets || []), ...(ds.events || [])].map((row, idx) => (
                          <tr key={row._id}>
                            <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                            <td className="border border-black px-2 py-1 text-center">{row.code}</td>
                            <td className="border border-black px-2 py-1">{row.name}</td>
                            <td className="border border-black px-2 py-1">
                              {row.authors
                                ? row.authors.map((a) => a.fullName).join(', ')
                                : row.organizer || '—'}
                            </td>
                            <td className="border border-black px-2 py-1 text-center">
                              {row.publishYear || row.eventYear}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Nhóm Nghiên cứu M09 */}
                {scope === 'M09' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh sách Nhóm Nghiên cứu ({ds.researchGroups?.length || 0} nhóm)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-24">Mã nhóm</th>
                          <th className="border border-black px-2 py-1">Tên Nhóm Nghiên cứu</th>
                          <th className="border border-black px-2 py-1 w-36">Trưởng nhóm</th>
                          <th className="border border-black px-2 py-1 w-48">Hướng nghiên cứu chủ đạo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.researchGroups || []).map((rg, idx) => {
                          const leader = (rg.members || []).find((m) => m.role === 'truong_nhom');
                          return (
                            <tr key={rg._id}>
                              <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                              <td className="border border-black px-2 py-1 text-center">{rg.code}</td>
                              <td className="border border-black px-2 py-1">{rg.name}</td>
                              <td className="border border-black px-2 py-1">
                                {leader ? [leader.academicDegree, leader.fullName].filter(Boolean).join(' ') : '—'}
                              </td>
                              <td className="border border-black px-2 py-1">
                                {rg.researchDirections}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Nhân sự KHCN M03 */}
                {scope === 'M03' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh sách Nhân sự Khoa học &amp; Công nghệ ({ds.people?.length || 0} nhân sự)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-28">Mã số</th>
                          <th className="border border-black px-2 py-1">Họ và tên</th>
                          <th className="border border-black px-2 py-1 w-28">Học vị</th>
                          <th className="border border-black px-2 py-1 w-44">Đơn vị công tác</th>
                          <th className="border border-black px-2 py-1 w-32">ORCID / h-index</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.people || []).map((p, idx) => (
                          <tr key={p._id}>
                            <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                            <td className="border border-black px-2 py-1 text-center">{p.code}</td>
                            <td className="border border-black px-2 py-1">{p.fullName}</td>
                            <td className="border border-black px-2 py-1 text-center">
                              {p.academicDegree || p.studentClass || '—'}
                            </td>
                            <td className="border border-black px-2 py-1">
                              {p.unitId?.name || p.externalOrganization || '—'}
                            </td>
                            <td className="border border-black px-2 py-1 text-center">
                              {[p.orcid, p.hIndex !== null && p.hIndex !== undefined ? `h=${p.hIndex}` : '']
                                .filter(Boolean)
                                .join(' · ') || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Văn bản KHCN M10 */}
                {scope === 'M10' && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      Danh mục Văn bản Quản lý KHCN ({ds.documents?.length || 0} văn bản)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-32">Số hiệu văn bản</th>
                          <th className="border border-black px-2 py-1">Trích yếu nội dung</th>
                          <th className="border border-black px-2 py-1 w-40">Cơ quan ban hành</th>
                          <th className="border border-black px-2 py-1 w-24">Ngày BH</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.documents || []).map((doc, idx) => (
                          <tr key={doc._id}>
                            <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                            <td className="border border-black px-2 py-1 text-center">
                              {doc.documentNumber}
                            </td>
                            <td className="border border-black px-2 py-1">{doc.title}</td>
                            <td className="border border-black px-2 py-1">{doc.issuingAgency}</td>
                            <td className="border border-black px-2 py-1 text-center">
                              {formatDateVN(doc.issuedDate)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Bảng Tổng hợp Giờ chuẩn NCKH theo Nhân sự (M11 & Executive) */}
                {showSection('M11') && (
                  <div>
                    <p className="font-bold text-[13px] mb-1">
                      {scope === 'executive' ? '3. ' : ''}Bảng tổng hợp Khối lượng &amp; Giờ chuẩn NCKH năm học{' '}
                      {academicYear} ({ds.lecturerConversions?.length || 0} nhân sự)
                    </p>
                    <table className="report-table w-full border-collapse border border-black text-[12px]">
                      <thead>
                        <tr className="bg-[#EEF1FB]">
                          <th className="border border-black px-2 py-1 w-10">TT</th>
                          <th className="border border-black px-2 py-1 w-28">Mã nhân sự</th>
                          <th className="border border-black px-2 py-1">Họ và tên Giảng viên / NCV</th>
                          <th className="border border-black px-2 py-1 w-44">Đơn vị công tác</th>
                          <th className="border border-black px-2 py-1 w-20">Số SP</th>
                          <th className="border border-black px-2 py-1 w-24">Tổng điểm</th>
                          <th className="border border-black px-2 py-1 w-28">Tổng giờ chuẩn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(ds.lecturerConversions || []).length === 0 ? (
                          <tr>
                            <td colSpan={7} className="border border-black px-3 py-2 text-center italic">
                              Chưa có dữ liệu chốt giờ chuẩn NCKH cho năm học {academicYear}.
                            </td>
                          </tr>
                        ) : (
                          <>
                            {ds.lecturerConversions.map((lc, idx) => (
                              <tr key={`${lc.personCode}-${idx}`}>
                                <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                                <td className="border border-black px-2 py-1 text-center">
                                  {lc.personCode}
                                </td>
                                <td className="border border-black px-2 py-1">
                                  {formatPersonWithDegree(lc.academicDegree, lc.personName)}
                                </td>
                                <td className="border border-black px-2 py-1">{lc.unitName}</td>
                                <td className="border border-black px-2 py-1 text-center">
                                  {lc.productCount}
                                </td>
                                <td className="border border-black px-2 py-1 text-right">
                                  {Number(lc.totalPoints).toFixed(2)}
                                </td>
                                <td className="border border-black px-2 py-1 text-right font-bold">
                                  {Number(lc.totalHours).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                            <tr className="total-row bg-slate-50 font-bold">
                              <td colSpan={5} className="border border-black px-2 py-1 text-right">
                                TỔNG CỘNG TOÀN KỲ ({ds.lecturerConversions.length} nhân sự)
                              </td>
                              <td className="border border-black px-2 py-1 text-right">
                                {Number(stats.totalConvertedPoints || 0).toFixed(2)}
                              </td>
                              <td className="border border-black px-2 py-1 text-right">
                                {Number(stats.totalConvertedHours || 0).toFixed(2)} giờ
                              </td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* PHẦN III: ĐÁNH GIÁ CHUNG & KIẾN NGHỊ ĐỀ XUẤT */}
              <div>
                <p className="section-title font-bold uppercase mt-3 mb-1">
                  III. ĐÁNH GIÁ CHUNG VÀ KIẾN NGHỊ, ĐỀ XUẤT
                </p>
                <p className="intro-text text-justify indent-8">
                  <strong>1. Đánh giá chung:</strong> {remarks}
                </p>
                <p className="intro-text text-justify indent-8">
                  <strong>2. Kiến nghị, đề xuất:</strong> {proposals}
                </p>
                <p className="intro-text text-justify indent-8">
                  Trên đây là báo cáo tổng hợp kết quả hoạt động Khoa học và Công nghệ, kính trình{' '}
                  <strong>{recipient}</strong> xem xét, chỉ đạo./.
                </p>
              </div>

              {/* KHỐI NƠI NHẬN & CHỮ KÝ 3 CỘT CHUẨN NGHỊ ĐỊNH 30/2020/NĐ-CP */}
              <table className="sign-block w-full border-collapse mt-5">
                <tbody>
                  <tr>
                    <td className="noi-nhan w-[28%] align-top text-[11.5px]">
                      <p className="font-bold italic underline">Nơi nhận:</p>
                      <p>- Như trên (để b/c);</p>
                      <p>- Ban Giám hiệu;</p>
                      <p>- Các Khoa, Viện liên quan;</p>
                      <p>- Lưu: VT, QLKH&amp;XB.</p>
                    </td>
                    <td className="sign-col w-[22%] text-center align-top">
                      <p className="sign-role font-bold uppercase">NGƯỜI LẬP BIỂU</p>
                      <p className="sign-note italic text-[11.5px]">(Ký, ghi rõ họ tên)</p>
                      <div className="sign-space h-16" />
                      <p className="sign-name font-bold">{reporterSigner}</p>
                    </td>
                    <td className="sign-col w-[25%] text-center align-top">
                      <p className="sign-role font-bold uppercase">{reviewerTitle}</p>
                      <p className="sign-note italic text-[11.5px]">(Ký, kiểm tra số liệu)</p>
                      <div className="sign-space h-16" />
                      <p className="sign-name font-bold">{reviewerSigner}</p>
                    </td>
                    <td className="sign-col w-[25%] text-center align-top">
                      <p className="sign-role font-bold uppercase">{approverTitle}</p>
                      <p className="sign-note italic text-[11.5px]">(Ký tên, đóng dấu)</p>
                      <div className="sign-space h-16" />
                      <p className="sign-name font-bold">{approverSigner}</p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
