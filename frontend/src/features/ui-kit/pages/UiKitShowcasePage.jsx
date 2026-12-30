import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Eye,
  Film,
  Image as ImageIcon,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CodeSuggestInput,
  ConfirmDialog,
  CurrencyInput,
  DataTable,
  Drawer,
  ExcelActionBar,
  FileUploadBox,
  Input,
  MediaPreviewModal,
  Modal,
  PageHeader,
  PasswordInput,
  SearchFilterBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../../components/index.js';
import { formatCurrencyVND, formatDateVN } from '../../../lib/formatters.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { toast } from '../../../stores/toast.store.js';

// Poster Infographic SVG tự chủ (không phụ thuộc mạng ngoài, co dãn sắc nét 4K)
const VHB_INFOGRAPHIC_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" fill="none">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1200" y2="675" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#141B45"/>
      <stop offset="55%" stop-color="#1C2766"/>
      <stop offset="100%" stop-color="#3447A5"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="675" rx="28" fill="url(#bg)"/>
  <circle cx="980" cy="180" r="220" stroke="rgba(255,255,255,0.08)" stroke-width="36"/>
  <circle cx="980" cy="180" r="320" stroke="rgba(255,255,255,0.05)" stroke-width="20"/>
  <rect x="72" y="72" width="290" height="42" rx="21" fill="rgba(255,255,255,0.14)"/>
  <text x="98" y="99" fill="#C7D2FE" font-family="Inter,Segoe UI,sans-serif" font-size="18" font-weight="700">VICTORIA HÒA BÌNH · RESEARCH</text>
  <text x="72" y="190" fill="#FFFFFF" font-family="Inter,Segoe UI,sans-serif" font-size="46" font-weight="800">Hệ sinh thái Quản lý NCKH &amp; Xuất bản</text>
  <text x="72" y="242" fill="#A5B4FC" font-family="Inter,Segoe UI,sans-serif" font-size="24" font-weight="500">11 Phân hệ chuẩn hóa · Minh chứng đa phương tiện · Báo cáo thời gian thực</text>
  <rect x="72" y="310" width="320" height="260" rx="22" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.18)"/>
  <text x="104" y="375" fill="#6EE7B7" font-family="Inter,Segoe UI,sans-serif" font-size="54" font-weight="800">M01–M11</text>
  <text x="104" y="425" fill="#FFFFFF" font-family="Inter,Segoe UI,sans-serif" font-size="22" font-weight="700">Kiến trúc Phân hệ Đồng bộ</text>
  <text x="104" y="465" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">Đề tài, NCKH SV, Công bố, Giáo trình,</text>
  <text x="104" y="492" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">SHTT, Nhóm NC, Văn bản &amp; Quy đổi.</text>
  <rect x="432" y="310" width="320" height="260" rx="22" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.18)"/>
  <text x="464" y="375" fill="#93C5FD" font-family="Inter,Segoe UI,sans-serif" font-size="54" font-weight="800">25 MB</text>
  <text x="464" y="425" fill="#FFFFFF" font-family="Inter,Segoe UI,sans-serif" font-size="22" font-weight="700">Đa phương tiện Co dãn</text>
  <text x="464" y="465" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">Hỗ trợ Ảnh (Zoom/Xoay), Video 16:9,</text>
  <text x="464" y="492" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">Audio, PDF trực tiếp &amp; Office.</text>
  <rect x="792" y="310" width="336" height="260" rx="22" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.18)"/>
  <text x="824" y="375" fill="#FDE68A" font-family="Inter,Segoe UI,sans-serif" font-size="54" font-weight="800">100%</text>
  <text x="824" y="425" fill="#FFFFFF" font-family="Inter,Segoe UI,sans-serif" font-size="22" font-weight="700">Responsive Đa Thiết Bị</text>
  <text x="824" y="465" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">Tự động thích ứng Mobile, Tablet,</text>
  <text x="824" y="492" fill="#CBD5E1" font-family="Inter,Segoe UI,sans-serif" font-size="17">Laptop 1366px và Màn hình 2K/4K.</text>
</svg>
`)}`;

const DEMO_RECORDS = [
  {
    _id: '1',
    code: 'DT-CNTT-2026-001',
    title: 'Nghiên cứu xây dựng hệ thống quản lý dữ liệu KHCN tập trung tại ĐH Victoria Hòa Bình',
    level: 'Cấp Trường',
    leader: 'TS. Nguyễn Văn An',
    budget: 45000000,
    updatedAt: '2026-12-28',
    status: 'dang_thuc_hien',
  },
  {
    _id: '2',
    code: 'DT-KT-2026-002',
    title: 'Mô hình chuyển đổi số quản trị đại học theo chuẩn kiểm định chất lượng',
    level: 'Cấp Bộ/Tỉnh',
    leader: 'PGS.TS. Trần Thị Minh',
    budget: 180000000,
    updatedAt: '2026-11-15',
    status: 'da_nghiem_thu',
  },
  {
    _id: '3',
    code: 'SV-CNTT-2026-005',
    title: 'Ứng dụng AI hỗ trợ tra cứu văn bản và quy chế học thuật cho sinh viên VHB',
    level: 'NCKH Sinh viên',
    leader: 'Đỗ Văn Khoa',
    budget: 12000000,
    updatedAt: '2026-12-20',
    status: 'thuyet_minh',
  },
];

export default function UiKitShowcasePage() {
  const localMediaInputRef = useRef(null);
  const [keyword, setKeyword] = useState('');
  const debouncedKw = useDebounce(keyword, 500);
  const [statusFilter, setStatusFilter] = useState('');
  const [suggestedCode, setSuggestedCode] = useState('DT-2026-001');
  const [demoBudget, setDemoBudget] = useState('15000000');
  const [files, setFiles] = useState([]);
  const [selectedRow, setSelectedRow] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  useEffect(() => {
    return () => {
      if (previewMedia?.url && previewMedia?.isLocalBlob) {
        URL.revokeObjectURL(previewMedia.url);
      }
    };
  }, [previewMedia]);

  const handleOpenLocalMedia = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewMedia?.url && previewMedia?.isLocalBlob) {
      URL.revokeObjectURL(previewMedia.url);
    }
    const blobUrl = URL.createObjectURL(file);
    setPreviewMedia({
      title: file.name,
      fileName: file.name,
      url: blobUrl,
      mimeType: file.type,
      sizeBytes: file.size,
      isLocalBlob: true,
    });
    e.target.value = '';
  };

  const handleCloseMedia = () => {
    if (previewMedia?.url && previewMedia?.isLocalBlob) {
      URL.revokeObjectURL(previewMedia.url);
    }
    setPreviewMedia(null);
  };

  const filtered = DEMO_RECORDS.filter((r) => {
    const matchKw =
      !debouncedKw ||
      r.title.toLowerCase().includes(debouncedKw.toLowerCase()) ||
      r.code.toLowerCase().includes(debouncedKw.toLowerCase());
    const matchStatus = !statusFilter || r.status === statusFilter;
    return matchKw && matchStatus;
  });

  const columns = [
    {
      key: 'code',
      header: 'Mã hồ sơ',
      render: (row) => <span className="font-mono font-semibold text-primary">{row.code}</span>,
    },
    {
      key: 'title',
      header: 'Tên đề tài / Hồ sơ',
      render: (row) => (
        <div>
          <p className="font-semibold text-heading line-clamp-1">{row.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Chủ nhiệm: {row.leader}</p>
        </div>
      ),
    },
    { key: 'level', header: 'Phân cấp' },
    {
      key: 'budget',
      header: 'Kinh phí',
      align: 'right',
      render: (row) => formatCurrencyVND(row.budget),
    },
    {
      key: 'updatedAt',
      header: 'Cập nhật',
      align: 'center',
      render: (row) => formatDateVN(row.updatedAt),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        code="UI KIT"
        title="Thư viện Shared Components & Đa phương tiện (M01–M11)"
        description="Toàn bộ thành phần UI, hiệu ứng chuyển động và trình xem đa phương tiện co dãn đa thiết bị dùng chung xuyên suốt 11 phân hệ."
        actions={
          <>
            <ExcelActionBar
              onImportClick={() => setModalOpen(true)}
              onExportClick={() =>
                toast.info('Đã kích hoạt mẫu thao tác xuất tệp Excel chuẩn VHB.')
              }
            />
            <Button leftIcon={Plus} onClick={() => setModalOpen(true)}>
              Mở Form Mẫu
            </Button>
          </>
        }
      />

      {/* Khu vực Trình diễn Đa phương tiện Co dãn Đa thiết bị (Responsive 16:9) */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent-soft text-primary flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-heading">
                Tích hợp Đa phương tiện Co dãn Đa thiết bị (Responsive Multimedia Viewer)
              </h2>
              <p className="text-xs text-muted-foreground">
                Tự động giữ chuẩn tỷ lệ khung hình 16:9 / object-contain trên Mobile, Tablet, Laptop và màn hình lớn
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={localMediaInputRef}
              type="file"
              accept="image/*,video/*,audio/*,.pdf"
              onChange={handleOpenLocalMedia}
              className="hidden"
            />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Upload}
              onClick={() => localMediaInputRef.current?.click()}
            >
              Mở thử Ảnh / Video / PDF từ máy
            </Button>
          </div>
        </CardHeader>

        <CardBody className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Khung preview 16:9 co dãn mượt */}
          <div className="lg:col-span-7">
            <div
              onClick={() =>
                setPreviewMedia({
                  kind: 'image',
                  title: 'Poster Kiến trúc Hệ thống Quản lý NCKH VHB (4K Vector)',
                  fileName: 'VHB-Research-Architecture-Poster.svg',
                  url: VHB_INFOGRAPHIC_SVG,
                  subtitle: 'Infographic Vector 16:9 · Hỗ trợ Phóng to, Thu nhỏ & Xoay góc 90°',
                })
              }
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPreviewMedia({
                    kind: 'image',
                    title: 'Poster Kiến trúc Hệ thống Quản lý NCKH VHB (4K Vector)',
                    fileName: 'VHB-Research-Architecture-Poster.svg',
                    url: VHB_INFOGRAPHIC_SVG,
                    subtitle: 'Infographic Vector 16:9 · Hỗ trợ Phóng to, Thu nhỏ & Xoay góc 90°',
                  });
                }
              }}
              className="group relative w-full aspect-video rounded-2xl overflow-hidden border border-border shadow-sm cursor-pointer bg-[#141B45]"
            >
              <img
                src={VHB_INFOGRAPHIC_SVG}
                alt="Poster Hệ sinh thái Quản lý NCKH VHB"
                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F1538]/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-250 flex items-end justify-between p-4">
                <span className="text-xs font-semibold text-white">
                  Nhấn để mở Trình xem Đa phương tiện (Zoom / Xoay / Toàn khung)
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#141B45] text-xs font-bold shadow-md">
                  <Eye className="w-3.5 h-3.5" /> Xem lớn
                </span>
              </div>
            </div>
          </div>

          {/* Tùy chọn trải nghiệm Animation, Toast & Media */}
          <div className="lg:col-span-5 space-y-4">
            <div className="space-y-1.5">
              <Badge variant="indigo">Responsive &amp; Micro-animations</Badge>
              <h3 className="text-base font-bold text-heading">
                Chuẩn hóa Hiển thị &amp; Thông báo Tương tác
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Mọi tệp đính kèm minh chứng ở các phân hệ <strong>M03 → M10</strong> đều tích hợp sẵn{' '}
                <code className="text-primary font-semibold">MediaPreviewModal</code> giúp xem trực tiếp ảnh nghiên cứu, video triển lãm (M08), âm thanh hội thảo và tài liệu PDF không cần rời trang.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                leftIcon={ImageIcon}
                onClick={() =>
                  setPreviewMedia({
                    kind: 'image',
                    title: 'Poster Kiến trúc Hệ thống Quản lý NCKH VHB',
                    fileName: 'VHB-Research-Architecture-Poster.svg',
                    url: VHB_INFOGRAPHIC_SVG,
                    subtitle: 'Infographic Vector 16:9 · Hỗ trợ Zoom & Xoay 90°',
                  })
                }
              >
                Xem Poster 16:9
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={Upload}
                onClick={() => localMediaInputRef.current?.click()}
              >
                Test Video / PDF máy bạn
              </Button>
            </div>

            <div className="pt-3 border-t border-border/70 space-y-2">
              <p className="text-xs font-bold text-heading flex items-center gap-1.5">
                <BellRing className="w-3.5 h-3.5 text-primary" />
                Kiểm tra hiệu ứng Toast Thông báo (có thanh tiến trình):
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    toast.success('Đã lưu hồ sơ đề tài KHCN và đồng bộ minh chứng thành công!')
                  }
                >
                  Toast Thành công
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    toast.info('Hệ thống vừa cập nhật dữ liệu biểu đồ thời gian thực.')
                  }
                >
                  Toast Thông tin
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    toast.warning('Hồ sơ thuyết minh cần bổ sung tệp quyết định phê duyệt.')
                  }
                >
                  Toast Cảnh báo
                </Button>
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Alerts & Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-heading">Thông báo trạng thái (Alert)</h2>
            <Badge variant="indigo">5 variants</Badge>
          </CardHeader>
          <CardBody className="space-y-3">
            <Alert variant="notice" showIcon={false}>
              Bạn đã đăng xuất. (Tone màu Rose Notice #FDEFEC chuẩn ảnh mẫu VHB)
            </Alert>
            <Alert variant="info">
              Quy tắc quy đổi đã dùng chốt số liệu sẽ tự tạo phiên bản mới khi chỉnh sửa (UC12).
            </Alert>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-sm font-bold text-heading">
              Nút bấm &amp; Nhãn trạng thái (Button &amp; StatusBadge)
            </h2>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary">Primary (#3447A5)</Button>
              <Button variant="secondary" leftIcon={Sparkles}>
                Secondary
              </Button>
              <Button variant="outline">Outline</Button>
              <Button variant="danger" onClick={() => setConfirmOpen(true)}>
                Xóa mềm (UC07)
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status="de_xuat" />
              <StatusBadge status="thuyet_minh" />
              <StatusBadge status="dang_thuc_hien" />
              <StatusBadge status="da_nghiem_thu" />
              <StatusBadge status="tam_dung" />
              <StatusBadge status="huy_bo" />
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Form Controls & FileUploadBox */}
      <Card>
        <CardHeader>
          <h2 className="text-sm font-bold text-heading">
            Ô nhập liệu dùng chung: Gợi ý mã tự động + Đính kèm Minh chứng &amp; Media ≤ 25 MB (UC08)
          </h2>
        </CardHeader>
        <CardBody className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <CodeSuggestInput
              moduleCode="M04"
              unitCode="CNTT"
              value={suggestedCode}
              onChange={(e) => setSuggestedCode(e.target.value)}
              onSuggested={(code) => setSuggestedCode(code)}
              helperText="Bấm 'Gợi ý' để sinh mã tự động."
            />
            <Input label="Tên đề tài tiếng Việt" required placeholder="Nhập tên đề tài KHCN..." />
            <CurrencyInput
              label="Kinh phí (Định dạng 100.000 VNĐ)"
              value={demoBudget}
              onValueChange={setDemoBudget}
              helperText="Tự tách dấu chấm & gợi ý mệnh giá."
            />
            <PasswordInput label="Ô mật khẩu mẫu" defaultValue="vhb2026" />
          </div>

          <FileUploadBox files={files} onChange={setFiles} />
        </CardBody>
      </Card>

      {/* SearchFilterBar + DataTable Full Màn Hình + Pagination + Drawer */}
      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(val) => {
          setKeyword(val);
          setPage(1);
        }}
        hasActiveFilters={Boolean(statusFilter)}
        onReset={() => {
          setKeyword('');
          setStatusFilter('');
          setPage(1);
        }}
        filters={[
          {
            key: 'status',
            placeholder: 'Tất cả trạng thái',
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
            options: [
              { value: 'thuyet_minh', label: 'Thuyết minh' },
              { value: 'dang_thuc_hien', label: 'Đang thực hiện' },
              { value: 'da_nghiem_thu', label: 'Đã nghiệm thu' },
            ],
          },
        ]}
      />

      <DataTable
        columns={columns}
        data={filtered}
        onRowClick={(row) => setSelectedRow(row)}
        onResetFilters={() => {
          setKeyword('');
          setStatusFilter('');
          setPage(1);
        }}
        pagination={{
          page,
          limit,
          total: filtered.length,
          onPageChange: setPage,
          onLimitChange: setLimit,
        }}
      />

      {/* Drawer xem chi tiết hồ sơ (UC04) */}
      <Drawer
        open={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        title={selectedRow?.code || 'Chi tiết hồ sơ'}
        subtitle="Xem thông tin chi tiết và danh mục tệp minh chứng (UC04)"
        footer={
          <Button variant="outline" size="sm" onClick={() => setSelectedRow(null)}>
            Đóng
          </Button>
        }
      >
        {selectedRow && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase">Tên hồ sơ</p>
              <p className="font-bold text-heading mt-1">{selectedRow.title}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-2 border-t border-border">
              <div>
                <p className="text-xs text-muted-foreground">Chủ nhiệm</p>
                <p className="font-medium mt-0.5">{selectedRow.leader}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Kinh phí</p>
                <p className="font-medium mt-0.5">{formatCurrencyVND(selectedRow.budget)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Cập nhật</p>
                <p className="font-medium mt-0.5">{formatDateVN(selectedRow.updatedAt)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Trạng thái</p>
                <div className="mt-1">
                  <StatusBadge status={selectedRow.status} />
                </div>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Modal Form mẫu */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Biểu mẫu thêm mới hồ sơ mẫu (UC05)"
        description="Sử dụng chung Modal, Input, Select, Textarea và FileUploadBox"
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setModalOpen(false);
                toast.success('Đã lưu biểu mẫu hồ sơ mẫu!');
              }}
            >
              Lưu hồ sơ
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Mã hồ sơ" required defaultValue={suggestedCode} />
            <Select
              label="Cấp quản lý"
              required
              options={[
                { value: 'truong', label: 'Cấp Trường' },
                { value: 'bo_tinh', label: 'Cấp Bộ / Tỉnh / Thành phố' },
                { value: 'quoc_gia', label: 'Cấp Quốc gia' },
              ]}
            />
          </div>
          <Textarea label="Tóm tắt nội dung" placeholder="Nhập tóm tắt mục tiêu và sản phẩm..." />
        </div>
      </Modal>

      {/* Trình xem Đa phương tiện Co dãn */}
      <MediaPreviewModal
        open={Boolean(previewMedia)}
        onClose={handleCloseMedia}
        media={previewMedia}
      />

      {/* ConfirmDialog Xóa mềm (UC07) */}
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast.warning('Đã đánh dấu xóa mềm hồ sơ mẫu.');
        }}
        title="Xác nhận xóa mềm hồ sơ (UC07)"
        description="Hồ sơ sẽ được đánh dấu ẩn khỏi danh sách tra cứu nhưng vẫn bảo toàn tệp minh chứng. Quản trị viên có thể khôi phục lại bất cứ lúc nào."
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
