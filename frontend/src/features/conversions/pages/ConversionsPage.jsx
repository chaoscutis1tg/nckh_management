import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  Users,
  AlertTriangle,
  ListChecks,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Input,
  Modal,
  OfficialReportModal,
  PageHeader,
  Pagination,
  SearchFilterBar,
  Select,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { formatDateTimeVN, formatPersonWithDegree } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { conversionsApi } from '../api/conversions.api.js';

const ACADEMIC_YEAR_OPTIONS = [
  { value: '2026-2027', label: 'Năm học 2026–2027' },
  { value: '2025-2026', label: 'Năm học 2025–2026' },
  { value: '2024-2025', label: 'Năm học 2024–2025' },
  { value: '2023-2024', label: 'Năm học 2023–2024' },
  { value: '2022-2023', label: 'Năm học 2022–2023' },
];

const RULE_YEAR_OPTIONS = [
  { value: 'ALL', label: 'Áp dụng mọi năm học (ALL)' },
  ...ACADEMIC_YEAR_OPTIONS,
];

const PRODUCT_CATEGORY_OPTIONS = [
  { value: 'project', label: 'Đề tài & Nhiệm vụ KHCN (M04)' },
  { value: 'student_project', label: 'Hướng dẫn NCKH Sinh viên (M05)' },
  { value: 'journal', label: 'Bài báo Tạp chí Khoa học (M06)' },
  { value: 'proceeding', label: 'Bài báo Kỷ yếu Hội thảo (M06)' },
  { value: 'teaching_material', label: 'Tài liệu Giảng dạy & Sách (M07)' },
  { value: 'ip_asset', label: 'Văn bằng Sở hữu Trí tuệ (M08)' },
];

const CATEGORY_SHORT_LABELS = {
  project: 'Đề tài KHCN',
  student_project: 'HD NCKH SV',
  journal: 'Bài báo Tạp chí',
  proceeding: 'Kỷ yếu Hội thảo',
  teaching_material: 'Giáo trình & Sách',
  ip_asset: 'Văn bằng SHTT',
};

const ROLE_LABELS = {
  chu_nhiem: 'Chủ nhiệm',
  thu_ky: 'Thư ký KH',
  thanh_vien_chinh: 'Thành viên chính',
  thanh_vien: 'Thành viên',
  gvhd_1: 'GVHD chính (1)',
  gvhd_2: 'GVHD 2',
  tac_gia_chinh: 'Tác giả chính',
  tac_gia_lien_he: 'Tác giả liên hệ',
  dong_tac_gia: 'Đồng tác giả',
  chu_bien: 'Chủ biên',
  dong_chu_bien: 'Đồng chủ biên',
};

const SUBTYPE_SUGGESTIONS = {
  project: [
    { value: 'Cấp Quốc gia', label: 'Cấp Quốc gia' },
    { value: 'Cấp Bộ/Tỉnh', label: 'Cấp Bộ/Tỉnh' },
    { value: 'Cấp Trường', label: 'Cấp Trường' },
    { value: 'ALL', label: 'Tất cả đề tài/nhiệm vụ (ALL)' },
  ],
  student_project: [
    { value: 'de_tai_nckh', label: 'Đề tài NCKH Sinh viên (de_tai_nckh)' },
    { value: 'khoi_nghiep', label: 'Dự án khởi nghiệp SV (khoi_nghiep)' },
    { value: 'ALL', label: 'Tất cả đề tài SV (ALL)' },
  ],
  journal: [
    { value: 'scopus_q1', label: 'Scopus Q1 (scopus_q1)' },
    { value: 'scopus_q2', label: 'Scopus Q2 (scopus_q2)' },
    { value: 'scopus_q3', label: 'Scopus Q3 (scopus_q3)' },
    { value: 'scopus_q4', label: 'Scopus Q4 (scopus_q4)' },
    { value: 'wos_scie', label: 'WoS SCIE / SSCI (wos_scie)' },
    { value: 'hdcdgs', label: 'Tạp chí tính điểm HĐCDGS (hdcdgs)' },
    { value: 'tt27_2025', label: 'Tạp chí chuẩn TT27/2025 (tt27_2025)' },
    { value: 'ALL', label: 'Mọi bài báo tạp chí khác (ALL)' },
  ],
  proceeding: [
    { value: 'quoc_te_co_isbn', label: 'Hội thảo Quốc tế có ISBN (quoc_te_co_isbn)' },
    { value: 'quoc_gia_co_isbn', label: 'Hội thảo Quốc gia có ISBN (quoc_gia_co_isbn)' },
    { value: 'cap_truong', label: 'Hội thảo Cấp Trường (cap_truong)' },
    { value: 'ALL', label: 'Mọi kỷ yếu hội thảo (ALL)' },
  ],
  teaching_material: [
    { value: 'giao_trinh', label: 'Giáo trình (giao_trinh)' },
    { value: 'bai_giang', label: 'Bài giảng (bai_giang)' },
    { value: 'chuyen_khao', label: 'Sách chuyên khảo (chuyen_khao)' },
    { value: 'tham_khao', label: 'Sách tham khảo (tham_khao)' },
    { value: 'hoc_lieu_so', label: 'Học liệu số / E-Learning (hoc_lieu_so)' },
    { value: 'de_cuong_hoc_phan', label: 'Tài liệu đào tạo / Đề cương HP (de_cuong_hoc_phan)' },
    { value: 'ALL', label: 'Tất cả học liệu & sách (ALL)' },
  ],
  ip_asset: [
    { value: 'sang_che', label: 'Bằng độc quyền Sáng chế (sang_che)' },
    { value: 'giai_phap_huu_ich', label: 'Giải pháp hữu ích (giai_phap_huu_ich)' },
    { value: 'quyen_tac_gia', label: 'Giấy chứng nhận Quyền tác giả (quyen_tac_gia)' },
    { value: 'ALL', label: 'Tất cả văn bằng SHTT (ALL)' },
  ],
};

const createEmptyRuleForm = () => ({
  ruleGroupCode: '',
  name: '',
  academicYear: 'ALL',
  productCategory: 'journal',
  subTypeMatch: 'scopus_q1',
  standardPoints: '2.0',
  standardHours: '600',
  distributionMode: 'lead_bonus',
  leadBonusPercent: '30',
  isActive: true,
  notes: '',
  createNewVersion: false,
});

export default function ConversionsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canRunDryRun = useAuthStore((s) => s.canRunConversionDryRun());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  // Tab chính: 'summary' (Tổng hợp GV) | 'details' (Chi tiết sản phẩm) | 'rules' (Quy tắc UC12)
  const [activeTab, setActiveTab] = useUrlState('tab', 'summary');
  const [academicYear, setAcademicYear] = useUrlState('year', '2026-2027');
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [categoryFilter, setCategoryFilter] = useUrlState('cat', '');
  const [personGroupFilter, setPersonGroupFilter] = useUrlState('group', '');
  const [showAllVersions, setShowAllVersions] = useState(false);
  const [includeDeletedRules, setIncludeDeletedRules] = useState(false);

  // Tìm kiếm giữ 500ms khi gõ & phân trang chuẩn đồng bộ URL
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  // Drawer xem chi tiết dòng quy đổi hoặc chi tiết quy tắc
  const [detailRow, setDetailRow] = useState(null);
  const [selectedRule, setSelectedRule] = useState(null);
  const [officialReportOpen, setOfficialReportOpen] = useState(false);

  // Modal Tính thử (Dry-run) & Chốt giờ (UC13)
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [dryRunLoading, setDryRunLoading] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [dryRunResult, setDryRunResult] = useState(null);
  const [previewPage, setPreviewPage] = useState(1);

  // Modal Thêm / Sửa Quy tắc quy đổi (UC12)
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [ruleForm, setRuleForm] = useState(createEmptyRuleForm);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingRule, setDeletingRule] = useState(null);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
    staleTime: 5 * 60 * 1000,
  });

  const unitOptions = (unitsQuery.data?.data || []).map((u) => ({
    value: u._id,
    label: `${u.code} – ${u.name}`,
  }));

  // 1. Truy vấn Tổng hợp giờ NCKH theo Nhân sự
  const summaryQuery = useQuery({
    queryKey: [
      'conversions',
      'lecturer-summary',
      {
        page,
        limit,
        keyword: debouncedKw,
        academicYear,
        unitId: unitFilter,
        personGroup: personGroupFilter,
      },
    ],
    enabled: activeTab === 'summary',
    queryFn: () =>
      conversionsApi.listLecturerSummary({
        page,
        limit,
        keyword: debouncedKw,
        academicYear,
        unitId: unitFilter || undefined,
        personGroup: personGroupFilter || undefined,
      }),
  });

  // 2. Truy vấn Chi tiết sản phẩm đã quy đổi
  const detailsQuery = useQuery({
    queryKey: [
      'conversions',
      'results',
      {
        page,
        limit,
        keyword: debouncedKw,
        academicYear,
        unitId: unitFilter,
        productCategory: categoryFilter,
        personGroup: personGroupFilter,
      },
    ],
    enabled: activeTab === 'details',
    queryFn: () =>
      conversionsApi.listResults({
        page,
        limit,
        keyword: debouncedKw,
        academicYear,
        unitId: unitFilter || undefined,
        productCategory: categoryFilter || undefined,
        personGroup: personGroupFilter || undefined,
      }),
  });

  // 3. Truy vấn Danh sách Quy tắc quy đổi (UC12)
  const rulesQuery = useQuery({
    queryKey: [
      'conversions',
      'rules',
      {
        page,
        limit,
        keyword: debouncedKw,
        productCategory: categoryFilter,
        allVersions: showAllVersions,
        includeDeleted: includeDeletedRules,
      },
    ],
    enabled: activeTab === 'rules',
    queryFn: () =>
      conversionsApi.listRules({
        page,
        limit,
        keyword: debouncedKw,
        productCategory: categoryFilter || undefined,
        allVersions: showAllVersions ? 'true' : undefined,
        includeDeleted: includeDeletedRules ? 'true' : undefined,
      }),
  });

  const overview = summaryQuery.data?.meta?.overview || null;

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    setPage(1);
  };

  // ==================== XỬ LÝ DRY-RUN & CHỐT GIỜ (UC13) ====================

  const handleOpenDryRun = async () => {
    setCalcModalOpen(true);
    setPreviewPage(1);
    setDryRunLoading(true);
    try {
      const res = await conversionsApi.runDryRun({
        academicYear,
        unitId: unitFilter || '',
      });
      setDryRunResult(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDryRunLoading(false);
    }
  };

  const handleFinalizeYear = async () => {
    setFinalizing(true);
    try {
      const res = await conversionsApi.finalizeYear({ academicYear });
      toast.success(res.message);
      setCalcModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['conversions'] });
      queryClient.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setFinalizing(false);
    }
  };

  // ==================== XỬ LÝ CRUD QUY TẮC QUY ĐỔI (UC12) ====================

  const openCreateRule = () => {
    setEditingRule(null);
    setRuleForm(createEmptyRuleForm());
    setRuleModalOpen(true);
  };

  const openEditRule = (row) => {
    setEditingRule(row);
    setRuleForm({
      ruleGroupCode: row.ruleGroupCode,
      name: row.name,
      academicYear: row.academicYear || 'ALL',
      productCategory: row.productCategory,
      subTypeMatch: row.subTypeMatch || 'ALL',
      standardPoints: String(row.standardPoints ?? 0),
      standardHours: String(row.standardHours ?? 0),
      distributionMode: row.distributionMode || 'lead_bonus',
      leadBonusPercent: String(row.leadBonusPercent ?? 30),
      isActive: Boolean(row.isActive),
      notes: row.notes || '',
      createNewVersion: false,
    });
    setRuleModalOpen(true);
  };

  const handleSaveRule = async (e) => {
    e?.preventDefault();
    setSavingRule(true);
    try {
      const payload = {
        ...ruleForm,
        standardPoints: Number(ruleForm.standardPoints),
        standardHours: Number(ruleForm.standardHours),
        leadBonusPercent: Number(ruleForm.leadBonusPercent),
      };

      const res = editingRule
        ? await conversionsApi.updateRule(editingRule._id, {
            ...payload,
            expectedUpdatedAt: editingRule.updatedAt,
          })
        : await conversionsApi.createRule(payload);

      toast.success(res.message);
      setRuleModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['conversions', 'rules'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async () => {
    if (!deletingRule) return;
    try {
      const res = await conversionsApi.deleteRule(deletingRule._id);
      toast.success(res.message);
      setDeletingRule(null);
      queryClient.invalidateQueries({ queryKey: ['conversions', 'rules'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestoreRule = async (row) => {
    try {
      const res = await conversionsApi.restoreRule(row._id);
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['conversions', 'rules'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  // ==================== ĐỊNH NGHĨA CỘT CHO 3 BẢNG ====================

  const summaryColumns = [
    {
      key: 'rank',
      header: 'Hạng',
      align: 'center',
      className: 'w-16',
      render: (r) => (
        <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-accent-soft text-primary font-mono font-bold text-xs">
          #{r.rank}
        </span>
      ),
    },
    {
      key: 'personCode',
      header: 'Mã nhân sự',
      render: (r) => <span className="font-mono font-bold text-primary">{r.personCode}</span>,
    },
    {
      key: 'personName',
      header: 'Họ và tên Nhân sự / Giảng viên',
      render: (r) => (
        <div>
          <p className="font-semibold text-heading">
            {formatPersonWithDegree(r.academicDegree, r.personName)}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{r.unitName}</p>
        </div>
      ),
    },
    {
      key: 'productCount',
      header: 'Số sản phẩm',
      align: 'center',
      render: (r) => (
        <div className="text-xs">
          <span className="font-bold text-heading">{r.productCount}</span> sản phẩm
          {r.leadCount > 0 && (
            <p className="text-[11px] text-primary font-medium">{r.leadCount} vai trò chính</p>
          )}
        </div>
      ),
    },
    {
      key: 'totalPoints',
      header: 'Tổng điểm KHCN',
      align: 'right',
      render: (r) => (
        <span className="font-bold text-teal-700 dark:text-teal-300 tabular-nums">
          {r.totalPoints.toFixed(2)} đ
        </span>
      ),
    },
    {
      key: 'totalHours',
      header: 'Giờ đạt / Định mức',
      align: 'right',
      render: (r) => {
        const isStu = r.quotaStatus === 'student_exempt' || /^SV-/i.test(String(r.personCode || ''));
        return (
          <div className="space-y-0.5">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-accent-soft text-heading font-extrabold text-xs tabular-nums">
              {r.totalHours.toFixed(2)}h
            </span>
            <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
              {isStu ? 'Không áp định mức GV' : `Định mức: ${r.quotaHours ?? 120}h`}
            </p>
          </div>
        );
      },
    },
    {
      key: 'quotaStatus',
      header: 'Đánh giá Định mức',
      align: 'center',
      render: (r) => {
        if (r.quotaStatus === 'student_exempt' || /^SV-/i.test(String(r.personCode || ''))) {
          return <Badge variant="indigo">Sinh viên NCKH</Badge>;
        }
        const diff = Number(r.diffHours ?? 0);
        if (diff > 0) {
          return (
            <Badge variant="success">
              Vượt +{diff.toFixed(1)}h ({r.completionPct}%)
            </Badge>
          );
        }
        if (diff === 0) {
          return <Badge variant="indigo">Đạt chuẩn (100%)</Badge>;
        }
        return (
          <Badge variant="warning">
            Thiếu {diff.toFixed(1)}h ({r.completionPct}%)
          </Badge>
        );
      },
    },
    {
      key: 'batchCode',
      header: 'Đợt chốt',
      align: 'center',
      render: (r) => <Badge variant="neutral">{r.batchCode}</Badge>,
    },
  ];

  const detailColumns = [
    {
      key: 'personName',
      header: 'Nhân sự thụ hưởng',
      render: (r) => (
        <div>
          <p className="font-semibold text-heading">
            {formatPersonWithDegree(r.academicDegree, r.personName)}
          </p>
          <p className="text-xs text-muted-foreground">
            {ROLE_LABELS[r.contributorRole] || r.contributorRole}
            {r.unitCode ? ` · ${r.unitCode}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'sourceTitle',
      header: 'Sản phẩm KHCN nguồn',
      render: (r) => (
        <div className="max-w-md">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold text-primary">{r.sourceCode}</span>
            <Badge variant="neutral">
              {CATEGORY_SHORT_LABELS[r.productCategory] || r.productCategory}
            </Badge>
          </div>
          <p className="font-medium text-foreground line-clamp-1 mt-0.5">{r.sourceTitle}</p>
        </div>
      ),
    },
    {
      key: 'rule',
      header: 'Quy tắc & Phiên bản',
      render: (r) => (
        <div className="text-xs">
          <span className="font-mono font-bold text-heading">
            {r.ruleGroupCode}{' '}
            <span className="px-1.5 py-0.5 rounded bg-accent-soft text-primary">
              v{r.ruleVersion}
            </span>
          </span>
          <p className="text-muted-foreground line-clamp-1 mt-0.5">
            Trần: {r.productStandardHours} giờ ({r.productStandardPoints} đ)
          </p>
        </div>
      ),
    },
    {
      key: 'shareRatio',
      header: 'Tỷ lệ hưởng',
      align: 'center',
      render: (r) => (
        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
          {(r.shareRatio * 100).toFixed(1)}%
        </span>
      ),
    },
    {
      key: 'convertedPoints',
      header: 'Điểm nhận',
      align: 'right',
      render: (r) => (
        <span className="font-mono font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
          {Number(r.convertedPoints).toFixed(2)}
        </span>
      ),
    },
    {
      key: 'convertedHours',
      header: 'Giờ quy đổi',
      align: 'right',
      render: (r) => (
        <span className="font-extrabold text-primary tabular-nums">
          {Number(r.convertedHours).toFixed(2)} giờ
        </span>
      ),
    },
  ];

  const ruleColumns = [
    {
      key: 'ruleGroupCode',
      header: 'Mã & Phiên bản',
      render: (r) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-primary">{r.ruleGroupCode}</span>
          <Badge variant={r.isLatest ? 'indigo' : 'neutral'}>v{r.version}</Badge>
          {r.isLockedBySnapshot && (
            <span
              title="Đã gắn với bảng chốt lịch sử (chỉnh sửa sẽ tự sinh phiên bản mới v+1)"
              className="text-amber-600"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'name',
      header: 'Tên quy tắc & Phân loại khớp',
      render: (r) => (
        <div className="max-w-md">
          <p className="font-semibold text-heading line-clamp-1">{r.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Nhóm: <strong>{CATEGORY_SHORT_LABELS[r.productCategory]}</strong> · Khớp mã:{' '}
            <code className="text-primary font-semibold">{r.subTypeMatch}</code> · Năm:{' '}
            {r.academicYear}
          </p>
        </div>
      ),
    },
    {
      key: 'standardPoints',
      header: 'Điểm trần',
      align: 'right',
      render: (r) => <span className="font-semibold tabular-nums">{r.standardPoints} đ</span>,
    },
    {
      key: 'standardHours',
      header: 'Giờ chuẩn trần',
      align: 'right',
      render: (r) => (
        <span className="font-bold text-heading tabular-nums">{r.standardHours} giờ</span>
      ),
    },
    {
      key: 'formula',
      header: 'Công thức chia',
      render: (r) => (
        <span className="text-xs text-muted-foreground">
          {r.distributionMode === 'equal_split'
            ? 'Chia đều 100% / N'
            : `Chính ${r.leadBonusPercent}% + Đều ${100 - r.leadBonusPercent}%`}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (r) =>
        r.deletedAt ? (
          <Badge variant="danger">Đã xóa</Badge>
        ) : r.isActive ? (
          <Badge variant="success">Đang áp dụng</Badge>
        ) : (
          <Badge variant="neutral">Ngừng áp dụng</Badge>
        ),
    },
    ...(isAdmin
      ? [
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            render: (r) => (
              <div
                className="inline-flex items-center gap-1"
                onClick={(e) => e.stopPropagation()}
              >
                {r.deletedAt ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={RotateCcw}
                    onClick={() => handleRestoreRule(r)}
                  >
                    Khôi phục
                  </Button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditRule(r)}
                      title="Chỉnh sửa / Nâng phiên bản quy tắc"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingRule(r)}
                      title="Xóa mềm / Ngừng áp dụng"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  const activeQuery =
    activeTab === 'summary'
      ? summaryQuery
      : activeTab === 'details'
        ? detailsQuery
        : rulesQuery;

  const activeColumns =
    activeTab === 'summary'
      ? summaryColumns
      : activeTab === 'details'
        ? detailColumns
        : ruleColumns;

  const personGroupFilterItem = !isLecturer
    ? [
        {
          key: 'personGroup',
          label: 'Đối tượng quy đổi',
          placeholder: isFacultyLeader ? 'Tất cả trong Khoa' : 'Tất cả (GV & SV)',
          value: personGroupFilter,
          onChange: (v) => {
            setPersonGroupFilter(v);
            setPage(1);
          },
          options: [
            { value: 'lecturer', label: 'Giảng viên (Tính định mức)' },
            { value: 'student', label: 'Sinh viên tham gia NCKH' },
          ],
        },
      ]
    : [];

  const activeFilters =
    activeTab === 'summary'
      ? [
          {
            key: 'academicYear',
            placeholder: 'Chọn năm học',
            value: academicYear,
            onChange: (v) => {
              setAcademicYear(v || '2026-2027');
              setPage(1);
            },
            options: ACADEMIC_YEAR_OPTIONS,
          },
          ...personGroupFilterItem,
          ...(canFilterByUnit
            ? [
                {
                  key: 'unitId',
                  placeholder: 'Tất cả đơn vị',
                  value: unitFilter,
                  onChange: (v) => {
                    setUnitFilter(v);
                    setPage(1);
                  },
                  options: unitOptions,
                },
              ]
            : []),
        ]
      : activeTab === 'details'
        ? [
            {
              key: 'academicYear',
              placeholder: 'Chọn năm học',
              value: academicYear,
              onChange: (v) => {
                setAcademicYear(v || '2026-2027');
                setPage(1);
              },
              options: ACADEMIC_YEAR_OPTIONS,
            },
            ...personGroupFilterItem,
            {
              key: 'productCategory',
              placeholder: 'Tất cả nhóm SP',
              value: categoryFilter,
              onChange: (v) => {
                setCategoryFilter(v);
                setPage(1);
              },
              options: PRODUCT_CATEGORY_OPTIONS,
            },
            ...(canFilterByUnit
              ? [
                  {
                    key: 'unitId',
                    placeholder: 'Tất cả đơn vị',
                    value: unitFilter,
                    onChange: (v) => {
                      setUnitFilter(v);
                      setPage(1);
                    },
                    options: unitOptions,
                  },
                ]
              : []),
          ]
        : [
            {
              key: 'productCategory',
              placeholder: 'Tất cả nhóm sản phẩm',
              value: categoryFilter,
              onChange: (v) => {
                setCategoryFilter(v);
                setPage(1);
              },
              options: PRODUCT_CATEGORY_OPTIONS,
            },
          ];

  const previewRows = dryRunResult?.lecturerSummary || [];
  const previewPageSize = 5;
  const pagedPreviewRows = previewRows.slice(
    (previewPage - 1) * previewPageSize,
    previewPage * previewPageSize
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      <PageHeader
        code="M11 · UC12–UC14"
        title={
          isLecturer
            ? 'Giờ NCKH & Định mức Quy đổi của tôi'
            : isFacultyLeader
              ? `Tổng hợp Giờ NCKH – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Quy đổi Điểm/Giờ NCKH & Báo cáo Tổng hợp'
        }
        description={
          isLecturer
            ? 'Theo dõi kết quả quy đổi điểm/giờ NCKH cá nhân qua các năm học, đánh giá định mức bắt buộc và tra cứu bảng công thức quy đổi.'
            : isFacultyLeader
              ? 'Theo dõi xếp hạng giờ NCKH của đội ngũ giảng viên trong Khoa/Viện và xuất sổ báo cáo tổng hợp.'
              : 'Cấu hình công thức quy đổi theo phiên bản bất biến (UC12), tính thử & chốt giờ NCKH năm học (UC13), xuất sổ báo cáo Excel 3 Sheet (UC10, UC14).'
        }
        actions={
          <>
            {canExport && (
              <>
                <Button
                  variant="outline"
                  leftIcon={FileSpreadsheet}
                  onClick={() =>
                    window.open(
                      conversionsApi.buildExportExcelUrl({
                        academicYear,
                        unitId: canFilterByUnit ? unitFilter : user?.unit?._id || '',
                      }),
                      '_blank'
                    )
                  }
                >
                  Xuất Excel (3 Sheet)
                </Button>
                <Button
                  variant="secondary"
                  leftIcon={FileText}
                  onClick={() => setOfficialReportOpen(true)}
                >
                  Báo cáo Hành chính (Word / PDF)
                </Button>
              </>
            )}

            {canRunDryRun && (
              <Button variant="secondary" leftIcon={Calculator} onClick={handleOpenDryRun}>
                {isAdmin ? 'Tính thử & Chốt giờ' : 'Tính thử (Dry-run)'}
              </Button>
            )}

            {isAdmin && activeTab === 'rules' && (
              <Button leftIcon={Plus} onClick={openCreateRule}>
                Thêm quy tắc
              </Button>
            )}
          </>
        }
      />

      {/* Thanh chuyển Tab + Chỉ số tổng hợp nhanh trên cùng 1 hàng (tối ưu chiều cao cho Bảng) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div role="tablist" aria-label="Các chế độ quản lý quy đổi NCKH" className="vhb-chip-scroll">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            onClick={() => switchTab('summary')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              activeTab === 'summary'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-card border border-border text-muted-foreground hover:bg-muted hover:text-heading'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Tổng hợp Giờ Nhân sự
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'details'}
            onClick={() => switchTab('details')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              activeTab === 'details'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-card border border-border text-muted-foreground hover:bg-muted hover:text-heading'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" />
            Chi tiết Sản phẩm Quy đổi
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rules'}
            onClick={() => switchTab('rules')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              activeTab === 'rules'
                ? 'bg-primary text-white shadow-xs'
                : 'bg-card border border-border text-muted-foreground hover:bg-muted hover:text-heading'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            {isAdmin ? 'Quy tắc Quy đổi (UC12)' : 'Bảng Định mức Quy đổi'}
          </button>
        </div>

        {activeTab === 'rules' ? (
          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={showAllVersions}
                onChange={(e) => {
                  setShowAllVersions(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-border text-primary focus:ring-primary"
              />
              <span>Hiển thị cả phiên bản cũ (v1, v2...)</span>
            </label>
            {isAdmin && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDeletedRules}
                  onChange={(e) => {
                    setIncludeDeletedRules(e.target.checked);
                    setPage(1);
                  }}
                  className="rounded border-border text-primary focus:ring-primary"
                />
                <span>Hiển thị quy tắc đã xóa mềm</span>
              </label>
            )}
          </div>
        ) : activeTab === 'details' ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="indigo">
              Năm học {academicYear}: {detailsQuery.data?.meta?.total ?? 0} dòng quy đổi sản phẩm
            </Badge>
            <Badge variant="neutral">Nhấn vào dòng để xem truy vết công thức</Badge>
          </div>
        ) : (
          overview && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="indigo">
                Năm học {overview.academicYear}: {overview.totalLecturers} nhân sự
              </Badge>
              <Badge variant="success">
                Tổng chốt: {Number(overview.grandHours || 0).toFixed(2)} giờ ({Number(overview.grandPoints || 0).toFixed(2)} điểm)
              </Badge>
            </div>
          )
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(val) => {
          setKeyword(val);
          setPage(1);
        }}
        searchPlaceholder={
          activeTab === 'rules'
            ? 'Tìm theo mã quy tắc, tên quy tắc, phân loại (giữ 500ms)...'
            : 'Tìm theo tên giảng viên, mã nhân sự, mã hoặc tên sản phẩm (hỗ trợ không dấu)...'
        }
        hasActiveFilters={Boolean(unitFilter || categoryFilter || personGroupFilter)}
        onReset={() => {
          setKeyword('');
          setUnitFilter('');
          setCategoryFilter('');
          setPersonGroupFilter('');
          setPage(1);
        }}
        filters={activeFilters}
      />

      <DataTable
        columns={activeColumns}
        data={activeQuery.data?.data || []}
        loading={activeQuery.isLoading}
        fetching={activeQuery.isFetching}
        onRowClick={
          activeTab === 'summary'
            ? (row) => {
                setKeyword(
                  row.personCode && row.personCode !== '—' ? row.personCode : row.personName
                );
                setActiveTab('details');
                setPage(1);
              }
            : activeTab === 'details'
              ? (row) => setDetailRow(row)
              : (row) => setSelectedRule(row)
        }
        emptyTitle={
          activeTab === 'rules'
            ? 'Chưa có quy tắc quy đổi nào phù hợp'
            : `Chưa có bảng chốt giờ NCKH cho năm học ${academicYear}`
        }
        emptyDescription={
          activeTab === 'rules'
            ? 'Quản trị viên có thể nhấn "Thêm quy tắc" để cấu hình điểm/giờ chuẩn.'
            : 'Nhấn nút "Tính thử & Chốt giờ" ở góc trên để quét toàn bộ sản phẩm đủ điều kiện và chốt bảng giờ chuẩn.'
        }
        onResetFilters={() => {
          setKeyword('');
          setUnitFilter('');
          setCategoryFilter('');
          setPersonGroupFilter('');
          setPage(1);
        }}
        pagination={{
          page: activeQuery.data?.meta?.page || page,
          limit: activeQuery.data?.meta?.limit || limit,
          total: activeQuery.data?.meta?.total || 0,
          onPageChange: setPage,
          onLimitChange: (l) => {
            setLimit(l);
            setPage(1);
          },
        }}
      />

      {/* Drawer xem chi tiết 1 dòng quy đổi sản phẩm */}
      <Drawer
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={detailRow ? `${detailRow.sourceCode} · ${detailRow.personName}` : 'Chi tiết quy đổi'}
        subtitle="Truy vết công thức & phiên bản quy tắc áp dụng tại thời điểm chốt (UC12, UC13)"
        footer={
          <Button variant="outline" size="sm" onClick={() => setDetailRow(null)}>
            Đóng
          </Button>
        }
      >
        {detailRow && (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-1">
              <p className="text-xs font-semibold text-primary uppercase">Kết quả thụ hưởng</p>
              <p className="text-2xl font-extrabold text-heading font-mono">
                {Number(detailRow.convertedHours).toFixed(2)} giờ chuẩn ·{' '}
                {Number(detailRow.convertedPoints).toFixed(2)} điểm
              </p>
              <p className="text-xs text-muted-foreground">
                Tỷ lệ phân bổ: <strong>{(detailRow.shareRatio * 100).toFixed(2)}%</strong> trên trần{' '}
                {detailRow.productStandardHours} giờ ({detailRow.productStandardPoints} điểm)
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-border">
              <div>
                <p className="text-muted-foreground">Nhân sự</p>
                <p className="font-bold text-heading mt-0.5">
                  {formatPersonWithDegree(detailRow.academicDegree, detailRow.personName)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Vai trò ghi nhận</p>
                <p className="font-semibold mt-0.5">
                  {ROLE_LABELS[detailRow.contributorRole] || detailRow.contributorRole}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Đơn vị</p>
                <p className="font-semibold mt-0.5">{detailRow.unitName || '—'}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Đợt chốt & Thời điểm</p>
                <p className="font-mono font-semibold mt-0.5">
                  {detailRow.batchCode} · {formatDateTimeVN(detailRow.finalizedAt)}
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-border space-y-1.5 text-xs">
              <p className="text-muted-foreground font-semibold uppercase">Sản phẩm KHCN nguồn</p>
              <p className="font-bold text-heading text-sm">{detailRow.sourceTitle}</p>
              <p className="text-muted-foreground">
                Mã hồ sơ: <strong className="font-mono text-primary">{detailRow.sourceCode}</strong>{' '}
                · Phân loại: <strong>{detailRow.sourceSubType || '—'}</strong>
              </p>
            </div>

            <div className="pt-3 border-t border-border space-y-1.5 text-xs">
              <p className="text-muted-foreground font-semibold uppercase">
                Phiên bản quy tắc bất biến (UC12)
              </p>
              <p className="font-semibold text-heading">
                {detailRow.ruleName} ({detailRow.ruleGroupCode} · v{detailRow.ruleVersion})
              </p>
            </div>
          </div>
        )}
      </Drawer>

      {/* Drawer xem chi tiết Quy tắc quy đổi (UC12) */}
      <Drawer
        open={Boolean(selectedRule)}
        onClose={() => setSelectedRule(null)}
        title={
          selectedRule
            ? `${selectedRule.ruleGroupCode} (v${selectedRule.version})`
            : 'Chi tiết Quy tắc quy đổi'
        }
        subtitle="Định mức điểm & giờ chuẩn NCKH theo phiên bản bất biến (UC12)"
        footer={
          <div className="flex items-center gap-2">
            {isAdmin && selectedRule && !selectedRule.deletedAt && (
              <Button
                size="sm"
                leftIcon={Pencil}
                onClick={() => {
                  const target = selectedRule;
                  setSelectedRule(null);
                  openEditRule(target);
                }}
              >
                Chỉnh sửa / Nâng phiên bản
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setSelectedRule(null)}>
              Đóng
            </Button>
          </div>
        }
      >
        {selectedRule && (
          <div className="space-y-4 text-sm">
            <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={selectedRule.isLatest ? 'indigo' : 'neutral'}>
                  Phiên bản v{selectedRule.version}
                </Badge>
                {selectedRule.isLockedBySnapshot && (
                  <Badge variant="warning">Đã khóa lịch sử chốt (UC12)</Badge>
                )}
                <Badge variant={selectedRule.isActive ? 'success' : 'neutral'}>
                  {selectedRule.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}
                </Badge>
              </div>
              <p className="text-base font-bold text-heading pt-1">{selectedRule.name}</p>
              <p className="text-xl font-extrabold text-primary font-mono">
                {selectedRule.standardHours} giờ chuẩn · {selectedRule.standardPoints} điểm
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-border">
              <div>
                <p className="text-muted-foreground">Nhóm sản phẩm KHCN</p>
                <p className="font-semibold text-heading mt-0.5">
                  {CATEGORY_SHORT_LABELS[selectedRule.productCategory] ||
                    selectedRule.productCategory}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Mã phân loại khớp tự động</p>
                <p className="font-mono font-bold text-primary mt-0.5">
                  {selectedRule.subTypeMatch || 'ALL'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Phạm vi năm học</p>
                <p className="font-semibold mt-0.5">{selectedRule.academicYear || 'ALL'}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Công thức phân bổ đồng tác giả</p>
                <p className="font-semibold mt-0.5">
                  {selectedRule.distributionMode === 'equal_split'
                    ? 'Chia đều 100% / N thành viên'
                    : `Vai trò chính ${selectedRule.leadBonusPercent}% + Chia đều ${100 - selectedRule.leadBonusPercent}%`}
                </p>
              </div>
            </div>

            {selectedRule.notes && (
              <div className="pt-3 border-t border-border space-y-1 text-xs">
                <p className="text-muted-foreground font-semibold uppercase">
                  Căn cứ pháp lý / Ghi chú quy chế
                </p>
                <p className="text-foreground leading-relaxed">{selectedRule.notes}</p>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Modal Tính thử (Dry-run) & Chốt bảng giờ năm học (UC13) */}
      <Modal
        open={calcModalOpen}
        onClose={() => setCalcModalOpen(false)}
        size="xl"
        title={`Tính thử & Chốt giờ NCKH – Năm học ${academicYear}`}
        description="Quét toàn bộ đề tài đã nghiệm thu, công bố khoa học, giáo trình/sách đã xuất bản và văn bằng SHTT đã cấp trong năm học."
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              leftIcon={Play}
              loading={dryRunLoading}
              onClick={handleOpenDryRun}
            >
              Quét &amp; Tính thử lại
            </Button>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setCalcModalOpen(false)}>
                Đóng
              </Button>
              {isAdmin && (
                <Button
                  size="sm"
                  leftIcon={CheckCircle2}
                  loading={finalizing}
                  disabled={!dryRunResult || dryRunResult.summary?.matchedProductCount === 0}
                  onClick={handleFinalizeYear}
                >
                  Chốt chính thức năm {academicYear}
                </Button>
              )}
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Năm học thực hiện quy đổi"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              options={ACADEMIC_YEAR_OPTIONS}
            />
            <div className="flex items-end">
              <Alert variant="info" className="w-full py-2">
                Khi chốt chính thức, các quy tắc được dùng sẽ khóa phiên bản bất biến (UC12).
              </Alert>
            </div>
          </div>

          {dryRunResult && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-border bg-surface-subtle p-3">
                  <p className="text-[11px] text-muted-foreground font-semibold">SP khớp quy tắc</p>
                  <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {dryRunResult.summary.matchedProductCount} /{' '}
                    {dryRunResult.summary.totalEligibleProducts}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-subtle p-3">
                  <p className="text-[11px] text-muted-foreground font-semibold">
                    SP chưa khớp (cảnh báo)
                  </p>
                  <p className="text-xl font-extrabold text-amber-600 dark:text-amber-300 mt-0.5">
                    {dryRunResult.summary.unmatchedProductCount}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface-subtle p-3">
                  <p className="text-[11px] text-muted-foreground font-semibold">
                    Nhân sự thụ hưởng
                  </p>
                  <p className="text-xl font-extrabold text-heading mt-0.5">
                    {dryRunResult.summary.totalLecturers}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/30 bg-accent-soft p-3">
                  <p className="text-[11px] text-primary font-semibold">Tổng giờ dự kiến</p>
                  <p className="text-xl font-extrabold text-primary mt-0.5">
                    {dryRunResult.summary.totalHours.toFixed(2)} giờ
                  </p>
                </div>
              </div>

              {/* Cảnh báo UC13: Sản phẩm chưa khớp quy tắc nào tuyệt đối KHÔNG tự gán = 0 */}
              {dryRunResult.unmatchedProducts?.length > 0 && (
                <div className="rounded-xl border border-amber-300 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-500/15 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                    <span>
                      Phát hiện {dryRunResult.unmatchedProducts.length} sản phẩm đủ điều kiện nhưng
                      CHƯA KHỚP quy tắc quy đổi (hệ thống tách riêng, không tự gán 0 giờ – UC13):
                    </span>
                  </div>
                  <ul className="space-y-1 text-xs text-amber-900/90 dark:text-amber-100/90 max-h-28 overflow-y-auto pl-6 list-disc">
                    {dryRunResult.unmatchedProducts.map((u) => (
                      <li key={`${u.productCategory}-${u.sourceCode}`}>
                        <strong className="font-mono">{u.sourceCode}</strong> – {u.sourceTitle}{' '}
                        <span className="text-amber-700 dark:text-amber-300">({u.reason})</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Bảng xem trước kết quả tính thử có phân trang */}
              <div className="rounded-xl border border-border overflow-x-auto bg-card">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-subtle text-muted-foreground uppercase border-b border-border">
                    <tr>
                      <th className="px-3.5 py-2.5">Nhân sự</th>
                      <th className="px-3.5 py-2.5">Đơn vị</th>
                      <th className="px-3.5 py-2.5 text-center">Số SP</th>
                      <th className="px-3.5 py-2.5 text-right">Tổng điểm</th>
                      <th className="px-3.5 py-2.5 text-right">Tổng giờ dự kiến</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {pagedPreviewRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          Chưa có sản phẩm nào khớp quy tắc trong năm học này.
                        </td>
                      </tr>
                    ) : (
                      pagedPreviewRows.map((row) => (
                        <tr key={row.key}>
                          <td className="px-3.5 py-2.5 font-semibold text-heading">
                            {formatPersonWithDegree(row.academicDegree, row.personName)}
                          </td>
                          <td className="px-3.5 py-2.5 text-muted-foreground">
                            {row.unitName || '—'}
                          </td>
                          <td className="px-3.5 py-2.5 text-center font-semibold">
                            {row.productCount}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono text-teal-700 dark:text-teal-300 font-semibold">
                            {row.totalPoints.toFixed(2)}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-mono font-bold text-primary">
                            {row.totalHours.toFixed(2)} giờ
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
                <Pagination
                  compact
                  page={previewPage}
                  limit={previewPageSize}
                  total={previewRows.length}
                  onPageChange={setPreviewPage}
                />
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Modal Thêm mới / Cập nhật Quy tắc Quy đổi (UC12) */}
      <Modal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        size="lg"
        title={
          editingRule
            ? `Chỉnh sửa quy tắc: ${editingRule.ruleGroupCode} (v${editingRule.version})`
            : 'Thêm mới Quy tắc Quy đổi Điểm/Giờ NCKH (UC12)'
        }
        description="Nếu một sản phẩm khớp nhiều quy tắc, hệ thống tự động chọn quy tắc có mức giờ chuẩn cao nhất."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRuleModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" leftIcon={Sparkles} loading={savingRule} onClick={handleSaveRule}>
              {editingRule?.isLockedBySnapshot
                ? `Lưu thành Phiên bản v${editingRule.version + 1}`
                : 'Lưu quy tắc'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          {editingRule?.isLockedBySnapshot && (
            <Alert variant="info">
              Quy tắc <strong>{editingRule.ruleGroupCode} (v{editingRule.version})</strong> đã được
              sử dụng trong bảng chốt giờ lịch sử. Khi lưu thay đổi, hệ thống sẽ tự động nhân bản
              thành <strong>phiên bản v{editingRule.version + 1}</strong> để không làm sai lệch số
              liệu các năm trước (UC12).
            </Alert>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Mã nhóm quy tắc"
              required
              disabled={Boolean(editingRule)}
              placeholder="VD: QD-TC-SCOPUS-Q1"
              value={ruleForm.ruleGroupCode}
              onChange={(e) =>
                setRuleForm((f) => ({ ...f, ruleGroupCode: e.target.value.toUpperCase() }))
              }
            />
            <Select
              label="Phạm vi Năm học"
              value={ruleForm.academicYear}
              onChange={(e) => setRuleForm((f) => ({ ...f, academicYear: e.target.value }))}
              options={RULE_YEAR_OPTIONS}
            />
          </div>

          <Input
            label="Tên quy tắc quy đổi"
            required
            placeholder="VD: Bài báo quốc tế thuộc danh mục Scopus Q1 / WoS SCIE"
            value={ruleForm.name}
            onChange={(e) => setRuleForm((f) => ({ ...f, name: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Loại hình sản phẩm KHCN"
              required
              value={ruleForm.productCategory}
              onChange={(e) => {
                const nextCat = e.target.value;
                const firstSub = SUBTYPE_SUGGESTIONS[nextCat]?.[0]?.value || 'ALL';
                setRuleForm((f) => ({
                  ...f,
                  productCategory: nextCat,
                  subTypeMatch: firstSub,
                }));
              }}
              options={PRODUCT_CATEGORY_OPTIONS}
            />

            <Select
              label="Phân loại chi tiết khớp tự động"
              value={ruleForm.subTypeMatch}
              onChange={(e) => setRuleForm((f) => ({ ...f, subTypeMatch: e.target.value }))}
              options={SUBTYPE_SUGGESTIONS[ruleForm.productCategory] || [{ value: 'ALL', label: 'Tất cả (ALL)' }]}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Điểm chuẩn trần sản phẩm"
              type="number"
              step="0.1"
              min="0"
              required
              value={ruleForm.standardPoints}
              onChange={(e) => setRuleForm((f) => ({ ...f, standardPoints: e.target.value }))}
            />
            <Input
              label="Giờ chuẩn NCKH trần sản phẩm"
              type="number"
              step="1"
              min="0"
              required
              value={ruleForm.standardHours}
              onChange={(e) => setRuleForm((f) => ({ ...f, standardHours: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Phương thức phân bổ đồng tác giả"
              value={ruleForm.distributionMode}
              onChange={(e) => setRuleForm((f) => ({ ...f, distributionMode: e.target.value }))}
              options={[
                {
                  value: 'lead_bonus',
                  label: 'Thưởng vai trò chính + phần dư chia đều (Tổng = 100%)',
                },
                { value: 'equal_split', label: 'Chia đều 100% cho toàn bộ thành viên' },
              ]}
            />
            {ruleForm.distributionMode === 'lead_bonus' && (
              <Input
                label="Tỷ lệ thưởng riêng Chủ nhiệm / Tác giả chính (%)"
                type="number"
                min="0"
                max="100"
                value={ruleForm.leadBonusPercent}
                onChange={(e) =>
                  setRuleForm((f) => ({ ...f, leadBonusPercent: e.target.value }))
                }
              />
            )}
          </div>

          <Textarea
            label="Ghi chú căn cứ pháp lý / quy chế"
            placeholder="VD: Theo Quyết định số 105/QĐ-VHB ngày 05/09/2026 của Hiệu trưởng Trường ĐH Victoria Hòa Bình..."
            value={ruleForm.notes}
            onChange={(e) => setRuleForm((f) => ({ ...f, notes: e.target.value }))}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingRule)}
        onClose={() => setDeletingRule(null)}
        onConfirm={handleDeleteRule}
        title="Xóa mềm / Ngừng áp dụng quy tắc quy đổi"
        description={`Bạn có chắc chắn muốn ngừng áp dụng hoặc xóa mềm quy tắc "${deletingRule?.name}" (${deletingRule?.ruleGroupCode})?`}
        confirmText="Xác nhận"
      />

      <OfficialReportModal
        open={officialReportOpen}
        onClose={() => setOfficialReportOpen(false)}
        initialScope="M11"
        initialAcademicYear={academicYear}
        initialUnitId={unitFilter}
      />
    </div>
  );
}
