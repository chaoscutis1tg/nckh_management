import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BookOpenCheck,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  FileSignature,
  FileText,
  FolderKanban,
  Handshake,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  CertificateAndDecisionModal,
  ConfirmDialog,
  CouncilEvaluationSection,
  CurrencyInput,
  DataTable,
  Drawer,
  EvidenceManager,
  ExcelActionBar,
  ExcelImportModal,
  FormEvidenceSection,
  Input,
  Modal,
  OnlineProposalModal,
  PageHeader,
  PersonSnapshotPicker,
  ProposalWorkflowPanel,
  QuickMediaStrip,
  ResearchProjectHubBar,
  SearchFilterBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { uploadPendingEvidenceFiles } from '../../../lib/evidenceUpload.js';
import {
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatPersonWithDegree,
} from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { studentProjectsApi } from '../../student-projects/api/studentProjects.api.js';
import { projectsApi } from '../api/projects.api.js';
import {
  DisbursementRequestsTabView,
  ProjectDisbursementPanel,
  ProjectPaymentProgressCell,
} from '../components/DisbursementWorkspace.jsx';
import {
  PAYMENT_STATUS_FILTER_OPTIONS,
  PROJECT_PAYMENT_STATUS_META,
  PROJECT_SORT_OPTIONS,
} from '../lib/disbursementMeta.js';

const STATUS_OPTIONS = [
  { value: 'de_xuat', label: 'Đề xuất' },
  { value: 'thuyet_minh', label: 'Thuyết minh' },
  { value: 'dang_thuc_hien', label: 'Đang thực hiện' },
  { value: 'tam_dung', label: 'Tạm dừng' },
  { value: 'huy_bo', label: 'Hủy bỏ' },
  { value: 'da_nghiem_thu', label: 'Đã nghiệm thu' },
];

const MEMBER_ROLES = [
  { value: 'chu_nhiem', label: 'Chủ nhiệm đề tài' },
  { value: 'thu_ky', label: 'Thư ký khoa học' },
  { value: 'thanh_vien_chinh', label: 'Thành viên chính' },
  { value: 'thanh_vien', label: 'Thành viên' },
];

const COUNCIL_ROLE_LABELS = {
  chu_tich: 'Chủ tịch Hội đồng',
  phan_bien_1: 'Ủy viên Phản biện 1',
  phan_bien_2: 'Ủy viên Phản biện 2',
  uy_vien: 'Ủy viên',
  thu_ky: 'Ủy viên Thư ký',
};

const RESEARCH_TYPE_ITEMS = [
  { value: 'co_ban', label: 'Nghiên cứu cơ bản' },
  { value: 'ung_dung', label: 'Nghiên cứu ứng dụng' },
  { value: 'trien_khai', label: 'Triển khai thực nghiệm' },
];

const RESEARCH_TYPE_LABELS = {
  co_ban: 'Nghiên cứu cơ bản',
  ung_dung: 'Nghiên cứu ứng dụng',
  trien_khai: 'Triển khai thực nghiệm',
};

const MIDTERM_STATUS_OPTIONS = [
  { value: 'chua_den_ky', label: 'Chưa đến kỳ kiểm tra giữa kỳ' },
  { value: 'da_nop', label: 'Đã nộp báo cáo giữa kỳ' },
  { value: 'dat_yeu_cau', label: 'Đạt yêu cầu kiểm tra giữa kỳ' },
  { value: 'can_bo_sung', label: 'Cần bổ sung tiến độ giữa kỳ' },
];

const MIDTERM_STATUS_META = {
  chua_den_ky: { label: 'Chưa đến kỳ giữa kỳ', variant: 'neutral' },
  da_nop: { label: 'Đã nộp BC giữa kỳ', variant: 'indigo' },
  dat_yeu_cau: { label: 'Đạt kiểm tra giữa kỳ', variant: 'success' },
  can_bo_sung: { label: 'Cần bổ sung giữa kỳ', variant: 'warning' },
};

const PARTNER_TYPE_OPTIONS = [
  { value: '', label: 'Không có đơn vị phối hợp ngoài' },
  { value: 'doanh_nghiep', label: 'Doanh nghiệp / Tập đoàn đối tác' },
  { value: 'benh_vien', label: 'Bệnh viện / Cơ sở Y tế lâm sàng' },
  { value: 'so_ban_nganh', label: 'Sở KH&CN / Cơ quan quản lý địa phương' },
  { value: 'vien_truong', label: 'Viện nghiên cứu / Trường đại học liên kết' },
  { value: 'khac', label: 'Tổ chức / Hiệp hội chuyên ngành khác' },
];

const createEmptyForm = () => ({
  code: '',
  recordCategory: 'de_tai',
  titleVi: '',
  titleEn: '',
  level: 'Cấp Trường',
  status: 'dang_thuc_hien',
  field: 'Khoa học kỹ thuật và công nghệ',
  researchTypes: ['ung_dung'],
  academicYear: '2026-2027',
  startDate: '',
  endDate: '',
  durationMonths: '12',
  contractNumber: '',
  contractSignedDate: '',
  assignmentDecisionNo: '',
  assignmentDecisionDate: '',
  midtermReportStatus: 'chua_den_ky',
  unitId: '',
  hostOrganization: {
    name: 'Trường Đại học Victoria Hòa Bình',
    phone: '',
    email: '',
    address: '',
    headName: '',
  },
  partnerOrganization: {
    name: '',
    organizationType: '',
    contactPerson: '',
    phone: '',
    address: '',
    transferContent: '',
  },
  thesisDetails: {
    urgencyAndOverview: '',
    objectives: '',
    scopeAndSubjects: '',
    methodology: '',
    expectedImpact: '',
  },
  extensions: [],
  members: [],
  councilEvaluation: {
    decisionNumber: '',
    decisionDate: '',
    members: [],
    averageScore: '',
    gradeCode: '',
    gradeLabel: '',
    notes: '',
  },
  outputs: {
    scientific: { enabled: false, description: '' },
    training: { enabled: false, description: '' },
    application: { enabled: false, description: '' },
  },
  budget: '',
  schoolBudget: '',
  counterpartBudget: '',
  counterpartSource: '',
  summary: '',
  keywords: '',
});

export default function ProjectsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  // Tab: '' (Tất cả) | 'de_tai' | 'nhiem_vu' | 'disbursements' (Đơn duyệt chi & Giải ngân)
  const [categoryTab, setCategoryTab] = useUrlState('cat', '');
  const isDisbursementTab = categoryTab === 'disbursements';

  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [levelFilter, setLevelFilter] = useUrlState('lvl', '');
  const [statusFilter, setStatusFilter] = useUrlState('status', '');
  const [proposalStageFilter, setProposalStageFilter] = useUrlState('pstage', '');
  const [paymentStatusFilter, setPaymentStatusFilter] = useUrlState('pay', '');
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [sortBy, setSortBy] = useUrlState('sort', 'updated_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [proposalModalOpen, setProposalModalOpen] = useState(false);
  const [certRecord, setCertRecord] = useState(null);
  const [certInitialType, setCertInitialType] = useState('decision');
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(createEmptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [drawerTab, setDrawerTab] = useState('info'); // 'info' | 'disbursement' | 'evidence'
  const [deletingItem, setDeletingItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const catalogsQuery = useQuery({
    queryKey: ['catalogs', 'all-active'],
    queryFn: () => catalogsApi.listItems({ all: 'true', activeOnly: 'true' }),
  });

  // M04 chuyên biệt 100% cho Đề tài & Nhiệm vụ NCKH Giảng viên (tách bạch rõ với M05 – Đề tài NCKH Sinh viên)
  const effectiveActorGroup = 'lecturer';

  const projectsQuery = useQuery({
    queryKey: [
      'projects',
      {
        page,
        limit,
        keyword: debouncedKw,
        actorGroup: effectiveActorGroup,
        viewScope: isLecturer ? viewScope : '',
        level: levelFilter,
        status: statusFilter,
        proposalStage: proposalStageFilter,
        paymentStatus: paymentStatusFilter,
        unitId: unitFilter,
        recordCategory: isDisbursementTab ? '' : categoryTab,
        sortBy,
        includeDeleted,
      },
    ],
    enabled: !isDisbursementTab,
    queryFn: () =>
      projectsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        actorGroup: effectiveActorGroup,
        viewScope: isLecturer && viewScope === 'mine' ? 'mine' : undefined,
        level: levelFilter || undefined,
        status: statusFilter || undefined,
        proposalStage: proposalStageFilter || undefined,
        paymentStatus: paymentStatusFilter || undefined,
        unitId: unitFilter || undefined,
        recordCategory: !isDisbursementTab && categoryTab ? categoryTab : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));
  const allCatalogs = catalogsQuery.data?.data || [];
  const levelOptions = allCatalogs
    .filter((c) => c.type === 'cap_quan_ly')
    .map((c) => ({ value: c.name, label: c.name }));
  const fieldOptions = allCatalogs
    .filter((c) => c.type === 'linh_vuc')
    .map((c) => ({ value: c.name, label: c.name }));

  const refreshDetailItem = async (id = detailItem?._id, mod = detailItem?.refModule) => {
    if (!id) return;
    try {
      const api = mod === 'M05' ? studentProjectsApi : projectsApi;
      const res = await api.getById(id);
      if (res?.data) {
        setDetailItem(
          mod === 'M05'
            ? {
                ...res.data,
                actorGroup: 'student',
                refModule: 'M05',
                recordCategory: 'nckh_sinh_vien',
                level: 'NCKH Sinh viên',
              }
            : { ...res.data, actorGroup: 'lecturer', refModule: 'M04' }
        );
      }
    } catch {
      // ignore
    }
  };

  const openProjectDetail = async (rowOrId, defaultInnerTab = 'info', targetMod = 'M04') => {
    setDrawerTab(defaultInnerTab);
    if (typeof rowOrId === 'string') {
      try {
        const api = targetMod === 'M05' ? studentProjectsApi : projectsApi;
        const res = await api.getById(rowOrId);
        if (res?.data) {
          setDetailItem(
            targetMod === 'M05'
              ? {
                  ...res.data,
                  actorGroup: 'student',
                  refModule: 'M05',
                  recordCategory: 'nckh_sinh_vien',
                  level: 'NCKH Sinh viên',
                }
              : { ...res.data, actorGroup: 'lecturer', refModule: 'M04' }
          );
        }
      } catch (err) {
        toast.error(err.message);
      }
    } else {
      setDetailItem(rowOrId);
    }
  };

  const suggestCode = async (cat = form.recordCategory, uId = form.unitId) => {
    try {
      const unitObj = units.find((u) => u._id === uId);
      const res = await projectsApi.suggestCode({
        recordCategory: cat,
        unitCode: unitObj?.code || '',
      });
      if (res?.data?.code) {
        setForm((prev) => ({ ...prev, code: res.data.code }));
      }
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = createEmptyForm();
    if (categoryTab && !isDisbursementTab) next.recordCategory = categoryTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode(next.recordCategory, next.unitId);
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    const totalB = Number(row.budget || 0);
    const counterpartB = Number(row.counterpartBudget || 0);
    const schoolB =
      row.schoolBudget !== undefined && row.schoolBudget !== null
        ? Number(row.schoolBudget)
        : Math.max(0, totalB - counterpartB);
    setForm({
      code: row.code || '',
      recordCategory: row.recordCategory || 'de_tai',
      titleVi: row.titleVi || '',
      titleEn: row.titleEn || '',
      level: row.level || 'Cấp Trường',
      status: row.status || 'dang_thuc_hien',
      field: row.field || '',
      researchTypes: row.researchTypes?.length ? row.researchTypes : ['ung_dung'],
      academicYear: row.academicYear || '2026-2027',
      startDate: row.startDate ? String(row.startDate).slice(0, 10) : '',
      endDate: row.endDate ? String(row.endDate).slice(0, 10) : '',
      durationMonths: String(row.durationMonths || 12),
      contractNumber: row.contractNumber || '',
      contractSignedDate: row.contractSignedDate ? String(row.contractSignedDate).slice(0, 10) : '',
      assignmentDecisionNo: row.assignmentDecisionNo || '',
      assignmentDecisionDate: row.assignmentDecisionDate ? String(row.assignmentDecisionDate).slice(0, 10) : '',
      midtermReportStatus: row.midtermReportStatus || 'chua_den_ky',
      unitId: row.unitId?._id || row.unitId || '',
      hostOrganization: {
        name: row.hostOrganization?.name || 'Trường Đại học Victoria Hòa Bình',
        phone: row.hostOrganization?.phone || '',
        email: row.hostOrganization?.email || '',
        address: row.hostOrganization?.address || '',
        headName: row.hostOrganization?.headName || '',
      },
      partnerOrganization: {
        name: row.partnerOrganization?.name || '',
        organizationType: row.partnerOrganization?.organizationType || '',
        contactPerson: row.partnerOrganization?.contactPerson || '',
        phone: row.partnerOrganization?.phone || '',
        address: row.partnerOrganization?.address || '',
        transferContent: row.partnerOrganization?.transferContent || '',
      },
      thesisDetails: {
        urgencyAndOverview: row.thesisDetails?.urgencyAndOverview || '',
        objectives: row.thesisDetails?.objectives || '',
        scopeAndSubjects: row.thesisDetails?.scopeAndSubjects || '',
        methodology: row.thesisDetails?.methodology || '',
        expectedImpact: row.thesisDetails?.expectedImpact || '',
      },
      extensions: (row.extensions || []).map((ext, i) => ({
        extensionNo: ext.extensionNo || i + 1,
        decisionNo: ext.decisionNo || '',
        previousEndDate: ext.previousEndDate ? String(ext.previousEndDate).slice(0, 10) : '',
        extendedEndDate: ext.extendedEndDate ? String(ext.extendedEndDate).slice(0, 10) : '',
        extendedMonths: String(ext.extendedMonths || 3),
        reason: ext.reason || '',
      })),
      members: row.members || [],
      councilEvaluation: row.councilEvaluation || {},
      outputs: {
        scientific: row.outputs?.scientific || { enabled: false, description: '' },
        training: row.outputs?.training || { enabled: false, description: '' },
        application: row.outputs?.application || { enabled: false, description: '' },
      },
      budget: totalB ? String(totalB) : '',
      schoolBudget: schoolB ? String(schoolB) : '',
      counterpartBudget: counterpartB ? String(counterpartB) : '',
      counterpartSource: row.counterpartSource || '',
      summary: row.summary || '',
      keywords: row.keywords || '',
    });
    setModalOpen(true);
  };

  const toggleResearchType = (val) => {
    setForm((prev) => {
      const exists = prev.researchTypes.includes(val);
      const next = exists
        ? prev.researchTypes.filter((t) => t !== val)
        : [...prev.researchTypes, val];
      return { ...prev, researchTypes: next.length ? next : ['ung_dung'] };
    });
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.titleVi.trim()) {
      toast.warning('Vui lòng nhập Tên đề tài tiếng Việt trước khi lưu.');
      return;
    }
    const leaderCount = (form.members || []).filter((m) => m.role === 'chu_nhiem').length;
    if (leaderCount !== 1) {
      toast.warning(
        `Mỗi đề tài bắt buộc có đúng 01 Chủ nhiệm đề tài (hiện đang chọn ${leaderCount} Chủ nhiệm).`
      );
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const schoolB = Number(form.schoolBudget || form.budget || 0);
      const counterB = Number(form.counterpartBudget || 0);
      const computedTotal = schoolB + counterB;
      const payload = {
        ...form,
        unitId: form.unitId || null,
        durationMonths: Number(form.durationMonths) || 12,
        schoolBudget: schoolB,
        counterpartBudget: counterB,
        budget: computedTotal,
        extensions: (form.extensions || []).map((ext, i) => ({
          extensionNo: i + 1,
          decisionNo: ext.decisionNo || '',
          previousEndDate: ext.previousEndDate || null,
          extendedEndDate: ext.extendedEndDate || null,
          extendedMonths: Number(ext.extendedMonths) || 3,
          reason: ext.reason || '',
        })),
      };

      const res = editingItem
        ? await projectsApi.update(editingItem._id, {
            ...payload,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await projectsApi.create(payload);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M04', res.data._id, pendingFiles);
      }
      setPendingFiles([]);

      if (res?.meta?.councilConflicts?.length > 0) {
        toast.warning(res.message, { title: 'Cảnh báo trùng thành viên Hội đồng (UC11)' });
      } else {
        toast.success(res.message);
      }

      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
      if (detailItem && editingItem && String(detailItem._id) === String(editingItem._id)) {
        await refreshDetailItem(editingItem._id);
      }
    } catch (err) {
      if (err.errors) setFieldErrors(err.errors);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem) return;
    try {
      await projectsApi.softDelete(deletingItem._id);
      toast.warning(`Đã đánh dấu xóa mềm đề tài ${deletingItem.code}.`);
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await projectsApi.restore(row._id);
      toast.success('Đã khôi phục đề tài KHCN.');
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const rows = projectsQuery.data?.data || [];
  const showBudgetCol = rows.length === 0 || rows.some((r) => r.budget !== null);

  const columns = [
    {
      key: 'code',
      header: 'Mã số / Hợp đồng',
      render: (r) => (
        <div className="space-y-1">
          <span className="font-mono font-bold text-primary block">{r.code}</span>
          {r.contractNumber ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-muted-foreground">
              <FileSignature className="w-3 h-3 text-primary shrink-0" />
              {r.contractNumber}
            </span>
          ) : (
            <Badge variant="neutral" className="text-[10px]">
              {r.recordCategory === 'nhiem_vu' ? 'Nhiệm vụ KHCN' : 'Đề tài Giảng viên'}
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'titleVi',
      header: 'Tên đề tài NCKH Giảng viên & Chủ nhiệm',
      render: (r) => {
        const leader = (r.members || []).find((m) => m.role === 'chu_nhiem');
        const outFlags = [
          r.outputs?.scientific?.enabled && ' I: Công bố',
          r.outputs?.training?.enabled && ' II: Đào tạo/SHTT',
          r.outputs?.application?.enabled && ' III: Ứng dụng',
        ].filter(Boolean);
        return (
          <div className="max-w-md space-y-1">
            <p className="font-semibold text-heading line-clamp-2">{r.titleVi}</p>
            <p className="text-xs text-muted-foreground">
              Chủ nhiệm:{' '}
              <strong className="text-foreground">
                {leader ? formatPersonWithDegree(leader.academicDegree, leader.fullName) : '—'}
              </strong>
              {r.unitId?.name ? ` · ${r.unitId.name}` : ''}
            </p>
            {(outFlags.length > 0 || r.partnerOrganization?.name || (r.extensions || []).length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {outFlags.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-accent-soft text-primary text-[10px] font-semibold">
                    SP cam kết:{outFlags.join(' ·')}
                  </span>
                )}
                {r.partnerOrganization?.name && (
                  <span className="px-1.5 py-0.5 rounded-md bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300 text-[10px] font-semibold truncate max-w-[180px]">
                    Đối tác: {r.partnerOrganization.name}
                  </span>
                )}
                {(r.extensions || []).length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 text-[10px] font-semibold">
                    Gia hạn {r.extensions.length} lần
                  </span>
                )}
              </div>
            )}
            <QuickMediaStrip
              mediaSummary={r.mediaSummary}
              onOpenAllEvidence={() => openProjectDetail(r, 'evidence')}
            />
          </div>
        );
      },
    },
    {
      key: 'level',
      header: 'Cấp / Thời hạn',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <p className="font-semibold text-heading">{r.level}</p>
          <p className="text-muted-foreground tabular-nums">
            {r.academicYear} · {r.durationMonths || 12} tháng
          </p>
        </div>
      ),
    },
    ...(showBudgetCol
      ? [
          {
            key: 'budgetProgress',
            header: 'Đã chi trả / Kinh phí duyệt',
            align: 'right',
            render: (r) => <ProjectPaymentProgressCell row={r} />,
          },
        ]
      : []),
    {
      key: 'grade',
      header: 'Xếp loại HĐ',
      align: 'center',
      render: (r) =>
        r.councilEvaluation?.gradeLabel ? (
          <Badge variant="indigo">{r.councilEvaluation.gradeLabel}</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (r) =>
        r.deletedAt ? <Badge variant="danger">Đã xóa</Badge> : <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (r) => (
        <div
          className="inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {canWrite ? (
            r.deletedAt ? (
              isAdmin && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={RotateCcw}
                  onClick={() => handleRestore(r)}
                >
                  Khôi phục
                </Button>
              )
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => openProjectDetail(r, 'disbursement')}
                  title="Duyệt chi phí & Giải ngân theo đợt"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                >
                  <Wallet className="w-4 h-4" />
                </button>
                {r.refModule !== 'M05' && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      title="Chỉnh sửa hồ sơ đề tài"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingItem(r)}
                      title="Xóa mềm đề tài"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </>
            )
          ) : r.budget !== null ? (
            <button
              type="button"
              onClick={() => openProjectDetail(r, 'disbursement')}
              title={
                isLecturer
                  ? 'Gửi đề nghị giải ngân / Xác nhận đã nhận tiền'
                  : 'Xem tiến độ chi phí đề tài'
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:bg-accent-soft hover:border-primary/40 text-xs font-semibold text-primary transition-colors cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{isLecturer ? 'Giải ngân' : 'Chi phí'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openProjectDetail(r, 'info')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-heading transition-colors cursor-pointer"
            >
              <span>Chi tiết</span>
            </button>
          )}
        </div>
      ),
    },
  ];

  // Tính toán thông tin tóm tắt cho Drawer Chi tiết Đề tài
  const detailBudget = Math.max(0, Number(detailItem?.budget) || 0);
  const detailDisbursed = Math.max(0, Number(detailItem?.disbursedAmount) || 0);
  const detailConfirmed = Math.max(0, Number(detailItem?.confirmedDisbursedAmount) || 0);
  const detailRemaining = Math.max(0, detailBudget - detailDisbursed);
  const detailPaidPct =
    detailBudget > 0 ? Math.min(100, Math.round((detailDisbursed / detailBudget) * 100)) : 0;
  const detailPayMeta =
    PROJECT_PAYMENT_STATUS_META[detailItem?.paymentStatus] || PROJECT_PAYMENT_STATUS_META.chua_chi;

  const isDetailParticipant = Boolean(
    detailItem &&
      user &&
      [...(detailItem.members || []), ...(detailItem.supervisors || [])].some(
        (m) =>
          (user.personId && m?.personId && String(m.personId) === String(user.personId)) ||
          (user.fullName && m?.fullName === user.fullName)
      )
  );
  const canEditDetailEvidence = (canWrite || isDetailParticipant) && !detailItem?.deletedAt;

  const keywordTags = String(detailItem?.keywords || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="space-y-3 sm:space-y-4">
      <ResearchProjectHubBar
        activeModule="M04"
        currentTotal={projectsQuery.data?.meta?.total ?? null}
      />

      <PageHeader
        code="M04 · F01"
        title={
          isLecturer
            ? `Đề tài NCKH Giảng viên – ${user?.unit?.name || 'Khoa'}`
            : isFacultyLeader
              ? `Đề tài NCKH Giảng viên – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Quản lý Đề tài & Nhiệm vụ NCKH Giảng viên'
        }
        description={
          isLecturer
            ? 'Không gian đề tài & nhiệm vụ KHCN dành cho đội ngũ Giảng viên trong Khoa: đăng ký thuyết minh đề xuất, theo dõi Hợp đồng NCKH, sản phẩm cam kết Dạng I–II–III và xác nhận giải ngân 2 phía.'
            : isFacultyLeader
              ? 'Quản lý chuyên biệt đề tài NCKH & nhiệm vụ KHCN của đội ngũ Giảng viên thuộc Khoa (sơ duyệt thuyết minh, hợp đồng, kiểm tra giữa kỳ, gia hạn, nghiệm thu). Đề tài của Sinh viên quản lý riêng tại mục M05.'
              : 'Quản lý toàn diện đề tài & nhiệm vụ NCKH Giảng viên các cấp (Cấp Khoa, Trường, Bộ/Tỉnh, Quốc gia), Hợp đồng NCKH, kinh phí đối ứng, sản phẩm cam kết Dạng I–II–III, Hội đồng nghiệm thu (UC11) và giải ngân 2 phía.'
        }
        actions={
          <>
            <ExcelActionBar
              reportScope="M04"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        projectsApi.buildExportUrl({
                          keyword: debouncedKw,
                          status: statusFilter,
                          level: levelFilter,
                          actorGroup: 'lecturer',
                          viewScope: isLecturer ? viewScope : undefined,
                          unitId: canFilterByUnit ? unitFilter : user?.unit?._id || '',
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {(isLecturer || isFacultyLeader) && (
              <Button leftIcon={Send} onClick={() => setProposalModalOpen(true)}>
                Đăng ký thuyết minh đề tài GV
              </Button>
            )}
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm đề tài Giảng viên
              </Button>
            )}
          </>
        }
      />

      {/* Thanh Tab Phân nhóm & Tab Đơn duyệt chi phí tập trung */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5 shrink-0">
        <div role="tablist" aria-label="Phân nhóm hồ sơ Đề tài Giảng viên M04" className="vhb-chip-scroll">
          {[
            { value: '', label: 'Tất cả đề tài GV', icon: FolderKanban },
            { value: 'de_tai', label: 'Đề tài NCKH Giảng viên' },
            { value: 'nhiem_vu', label: 'Nhiệm vụ KHCN&ĐMST đặt hàng' },
            { value: 'disbursements', label: 'Đơn duyệt chi & Giải ngân GV', icon: Wallet },
          ].map((t) => {
            const TabIcon = t.icon;
            const active = categoryTab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setCategoryTab(t.value);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
                }`}
              >
                {TabIcon && <TabIcon className="w-3.5 h-3.5" />}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {!isDisbursementTab && isAdmin && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(e) => {
                setIncludeDeleted(e.target.checked);
                setPage(1);
              }}
              className="rounded border-border text-primary"
            />
            <span>Hiển thị đề tài đã xóa mềm</span>
          </label>
        )}
      </div>

      {isDisbursementTab ? (
        <DisbursementRequestsTabView
          refModule="M04"
          allowModuleFilter={false}
          unitOptions={unitOptions}
          onOpenProjectById={(pid, mod) => openProjectDetail(pid, 'disbursement', mod || 'M04')}
        />
      ) : (
        <>
          <SearchFilterBar
            keyword={keyword}
            onKeywordChange={(v) => {
              setKeyword(v);
              setPage(1);
            }}
            searchPlaceholder="Tìm theo mã đề tài, số hợp đồng NCKH, tên đề tài hoặc tên giảng viên chủ nhiệm..."
            hasActiveFilters={Boolean(
              levelFilter ||
                statusFilter ||
                proposalStageFilter ||
                paymentStatusFilter ||
                unitFilter ||
                (isLecturer && viewScope === 'mine')
            )}
            sortValue={sortBy}
            onSortChange={(v) => {
              setSortBy(v);
              setPage(1);
            }}
            sortOptions={PROJECT_SORT_OPTIONS}
            onReset={() => {
              setKeyword('');
              setViewScope('faculty');
              setLevelFilter('');
              setStatusFilter('');
              setProposalStageFilter('');
              setPaymentStatusFilter('');
              setUnitFilter('');
              setSortBy('updated_desc');
              setPage(1);
            }}
            filters={[
              ...(isLecturer
                ? [
                    {
                      key: 'viewScope',
                      label: 'Phạm vi trong Khoa',
                      placeholder: 'Tất cả đề tài GV trong Khoa',
                      value: viewScope === 'mine' ? 'mine' : '',
                      onChange: (v) => {
                        setViewScope(v || 'faculty');
                        setPage(1);
                      },
                      options: [{ value: 'mine', label: 'Đề tài tôi tham gia' }],
                    },
                  ]
                : []),
              {
                key: 'level',
                label: 'Cấp quản lý',
                placeholder: 'Tất cả cấp đề tài',
                value: levelFilter,
                onChange: (v) => {
                  setLevelFilter(v);
                  setPage(1);
                },
                options:
                  levelOptions.length > 0
                    ? levelOptions
                    : [
                        { value: 'Cấp Khoa', label: 'Cấp Khoa' },
                        { value: 'Cấp Trường', label: 'Cấp Trường' },
                        { value: 'Cấp Bộ / Tỉnh', label: 'Cấp Bộ / Tỉnh' },
                        { value: 'Cấp Quốc gia', label: 'Cấp Quốc gia' },
                      ],
              },
              {
                key: 'status',
                label: 'Trạng thái đề tài',
                placeholder: 'Tất cả trạng thái',
                value: statusFilter,
                onChange: (v) => {
                  setStatusFilter(v);
                  setPage(1);
                },
                options: STATUS_OPTIONS,
              },
              {
                key: 'proposalStage',
                label: 'Luồng duyệt 3 cấp',
                placeholder: 'Tất cả bước xét duyệt',
                value: proposalStageFilter,
                onChange: (v) => {
                  setProposalStageFilter(v);
                  setPage(1);
                },
                options: [
                  { value: 'faculty_review', label: 'Chờ Trưởng khoa sơ duyệt' },
                  { value: 'office_review', label: 'Đã qua Khoa – Chờ QLKH&XB duyệt' },
                  { value: 'revision_requested', label: 'Yêu cầu chỉnh sửa thuyết minh' },
                  { value: 'approved', label: 'Đã phê duyệt trực tuyến' },
                ],
              },
              ...(canWrite || isFacultyLeader || viewScope === 'mine'
                ? [
                    {
                      key: 'paymentStatus',
                      label: 'Tiến độ chi trả',
                      placeholder: 'Tất cả tiến độ chi',
                      value: paymentStatusFilter,
                      onChange: (v) => {
                        setPaymentStatusFilter(v);
                        setPage(1);
                      },
                      options: PAYMENT_STATUS_FILTER_OPTIONS,
                    },
                  ]
                : []),
              ...(canFilterByUnit
                ? [
                    {
                      key: 'unit',
                      label: 'Đơn vị / Khoa',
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
            ]}
          />

          <DataTable
            columns={columns}
            data={rows}
            loading={projectsQuery.isLoading}
            fetching={projectsQuery.isFetching}
            onRowClick={(row) => openProjectDetail(row, 'info')}
            onResetFilters={() => {
              setKeyword('');
              setStatusFilter('');
              setPaymentStatusFilter('');
              setUnitFilter('');
              setSortBy('updated_desc');
              setPage(1);
            }}
            pagination={{
              page: projectsQuery.data?.meta?.page || page,
              limit: projectsQuery.data?.meta?.limit || limit,
              total: projectsQuery.data?.meta?.total || 0,
              onPageChange: setPage,
              onLimitChange: (l) => {
                setLimit(l);
                setPage(1);
              },
            }}
          />
        </>
      )}

      {/* MODAL FORM F01 THÊM / CẬP NHẬT ĐỀ TÀI NCKH GIẢNG VIÊN */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Cập nhật Đề tài NCKH Giảng viên: ${editingItem.code}`
            : 'Thêm mới Đề tài / Nhiệm vụ NCKH Giảng viên (Form F01)'
        }
        description="Chuẩn quản lý đề tài KHCN Giảng viên đại học: Hợp đồng NCKH, Thuyết minh chuyên môn, Sản phẩm cam kết Dạng I–II–III, Kinh phí Trường cấp & Đối ứng, Gia hạn tiến độ và Hội đồng nghiệm thu."
        size="2xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu hồ sơ Đề tài GV (F01)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* KHỐI 1: HÀNH CHÍNH & PHÂN LOẠI */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Phân nhóm nhiệm vụ"
              value={form.recordCategory}
              onChange={(e) => {
                const cat = e.target.value;
                setForm((p) => ({ ...p, recordCategory: cat }));
                if (!editingItem) suggestCode(cat, form.unitId);
              }}
              options={[
                { value: 'de_tai', label: 'Đề tài NCKH Giảng viên' },
                { value: 'nhiem_vu', label: 'Nhiệm vụ KHCN&ĐMST đặt hàng' },
              ]}
            />

            <Input
              label="Mã đề tài / nhiệm vụ"
              required
              value={form.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
              error={fieldErrors.code}
              rightAddon={
                <button
                  type="button"
                  onClick={() => suggestCode()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft text-primary text-[11px] font-semibold"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Gợi ý</span>
                </button>
              }
            />

            <Select
              label="Cấp quản lý"
              required
              value={form.level}
              onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))}
              options={
                levelOptions.length
                  ? levelOptions
                  : [
                      { value: 'Cấp Khoa', label: 'Cấp Khoa' },
                      { value: 'Cấp Trường', label: 'Cấp Trường' },
                      { value: 'Cấp Bộ / Tỉnh', label: 'Cấp Bộ / Tỉnh' },
                      { value: 'Cấp Quốc gia', label: 'Cấp Quốc gia' },
                    ]
              }
            />

            <Select
              label="Trạng thái thực hiện"
              required
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={STATUS_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tên đề tài tiếng Việt"
              required
              value={form.titleVi}
              onChange={(e) => setForm((p) => ({ ...p, titleVi: e.target.value }))}
              error={fieldErrors.titleVi}
              placeholder="Nhập tên chính thức theo Quyết định giao đề tài & Hợp đồng NCKH..."
            />
            <Input
              label="Tên đề tài tiếng Anh"
              value={form.titleEn}
              onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
              placeholder="English research project title..."
            />
          </div>

          {/* KHỐI 2: HỢP ĐỒNG NCKH, QUYẾT ĐỊNH GIAO & TIẾN ĐỘ GIỮA KỲ */}
          <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
              <FileSignature className="w-3.5 h-3.5 text-primary" />
              <span>Hợp đồng NCKH, Quyết định Giao nhiệm vụ &amp; Kiểm tra Giữa kỳ</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <Input
                label="Số Hợp đồng NCKH"
                placeholder="VD: 18/2026/HĐ-KHCN-VHB"
                value={form.contractNumber}
                onChange={(e) => setForm((p) => ({ ...p, contractNumber: e.target.value }))}
              />
              <Input
                label="Ngày ký Hợp đồng"
                type="date"
                value={form.contractSignedDate}
                onChange={(e) => setForm((p) => ({ ...p, contractSignedDate: e.target.value }))}
              />
              <Input
                label="Số Quyết định giao đề tài"
                placeholder="VD: 205/QĐ-VHB"
                value={form.assignmentDecisionNo}
                onChange={(e) => setForm((p) => ({ ...p, assignmentDecisionNo: e.target.value }))}
              />
              <Input
                label="Ngày QĐ giao đề tài"
                type="date"
                value={form.assignmentDecisionDate}
                onChange={(e) => setForm((p) => ({ ...p, assignmentDecisionDate: e.target.value }))}
              />
              <Select
                label="Kiểm tra tiến độ giữa kỳ"
                value={form.midtermReportStatus}
                onChange={(e) => setForm((p) => ({ ...p, midtermReportStatus: e.target.value }))}
                options={MIDTERM_STATUS_OPTIONS}
              />
            </div>
          </div>

          {/* KHỐI 3: ĐƠN VỊ, LĨNH VỰC & CƠ CẤU KINH PHÍ (TRƯỜNG CẤP + ĐỐI ỨNG) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Khoa / Viện chủ trì"
              placeholder="-- Chọn Khoa / Viện --"
              value={form.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setForm((p) => ({ ...p, unitId: uId }));
                if (!editingItem) suggestCode(form.recordCategory, uId);
              }}
              options={unitOptions}
            />
            <Select
              label="Lĩnh vực nghiên cứu KHCN"
              value={form.field}
              onChange={(e) => setForm((p) => ({ ...p, field: e.target.value }))}
              options={
                fieldOptions.length
                  ? fieldOptions
                  : [
                      {
                        value: 'Khoa học kỹ thuật và công nghệ',
                        label: 'Khoa học kỹ thuật và công nghệ',
                      },
                    ]
              }
            />
            <Input
              label="Năm học thực hiện"
              value={form.academicYear}
              onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
              placeholder="2026-2027"
            />
          </div>

          <div className="p-4 rounded-xl border border-primary/20 bg-accent-soft/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                <span>Cơ cấu Kinh phí Thực hiện (Ngân sách Trường + Kinh phí Đối ứng / Tài trợ)</span>
              </p>
              <Badge variant="indigo">
                Tổng kinh phí đề tài:{' '}
                {formatCurrencyVND(
                  Number(form.schoolBudget || form.budget || 0) + Number(form.counterpartBudget || 0)
                )}
              </Badge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <CurrencyInput
                label="Ngân sách Trường / Nhà nước cấp"
                value={form.schoolBudget !== '' ? form.schoolBudget : form.budget}
                onValueChange={(val) =>
                  setForm((p) => ({
                    ...p,
                    schoolBudget: val,
                    budget: String((Number(val) || 0) + (Number(p.counterpartBudget) || 0)),
                  }))
                }
                error={fieldErrors.budget}
              />
              <CurrencyInput
                label="Kinh phí đối ứng / Tài trợ ngoài"
                value={form.counterpartBudget}
                onValueChange={(val) =>
                  setForm((p) => ({
                    ...p,
                    counterpartBudget: val,
                    budget: String(
                      (Number(p.schoolBudget !== '' ? p.schoolBudget : p.budget) || 0) +
                        (Number(val) || 0)
                    ),
                  }))
                }
              />
              <Input
                label="Nguồn kinh phí đối ứng / Tài trợ"
                placeholder="VD: Quỹ R&D Doanh nghiệp / Bệnh viện phối hợp..."
                value={form.counterpartSource}
                onChange={(e) => setForm((p) => ({ ...p, counterpartSource: e.target.value }))}
              />
            </div>
          </div>

          {/* KHỐI 4: THỜI HẠN THỰC HIỆN (THÁNG) & LOẠI HÌNH NGHIÊN CỨU */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <div className="sm:col-span-2">
              <Select
                label="Thời hạn (Tháng)"
                value={form.durationMonths}
                onChange={(e) => setForm((p) => ({ ...p, durationMonths: e.target.value }))}
                options={[
                  { value: '6', label: '06 tháng' },
                  { value: '12', label: '12 tháng' },
                  { value: '18', label: '18 tháng' },
                  { value: '24', label: '24 tháng' },
                  { value: '36', label: '36 tháng' },
                ]}
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Từ ngày"
                type="date"
                value={form.startDate}
                onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
              />
            </div>
            <div className="sm:col-span-3">
              <Input
                label="Đến ngày (Hạn nghiệm thu)"
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                error={fieldErrors.endDate}
              />
            </div>
            <div className="sm:col-span-4">
              <span className="block text-[13px] font-semibold text-heading mb-1.5">
                Loại hình nghiên cứu
              </span>
              <div className="flex flex-wrap gap-1.5">
                {RESEARCH_TYPE_ITEMS.map((rt) => {
                  const active = form.researchTypes.includes(rt.value);
                  return (
                    <button
                      key={rt.value}
                      type="button"
                      onClick={() => toggleResearchType(rt.value)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : 'bg-card text-muted-foreground border-border'
                      }`}
                    >
                      {rt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* KHỐI 5: GIA HẠN TIẾN ĐỘ THỰC HIỆN (TỐI ĐA 2 LẦN) */}
          <div className="p-4 rounded-xl border border-border bg-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                <span>Lịch sử Gia hạn Tiến độ Đề tài ({form.extensions.length}/2 lần tối đa)</span>
              </p>
              {form.extensions.length < 2 && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  leftIcon={Plus}
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      extensions: [
                        ...p.extensions,
                        {
                          extensionNo: p.extensions.length + 1,
                          decisionNo: '',
                          previousEndDate: p.endDate || '',
                          extendedEndDate: '',
                          extendedMonths: '3',
                          reason: '',
                        },
                      ],
                    }))
                  }
                >
                  Thêm đợt gia hạn
                </Button>
              )}
            </div>

            {form.extensions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Đề tài thực hiện đúng tiến độ hợp đồng ban đầu (chưa phát sinh phụ lục xin gia hạn).
              </p>
            ) : (
              <div className="space-y-2.5">
                {form.extensions.map((ext, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-surface-subtle border border-border grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="sm:col-span-3">
                      <Input
                        label={`Lần ${idx + 1} · Số Công văn / Phụ lục`}
                        placeholder="VD: PL01-18/HĐ-KHCN"
                        value={ext.decisionNo}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            extensions: p.extensions.map((it, i) =>
                              i === idx ? { ...it, decisionNo: val } : it
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        label="Số tháng gia hạn"
                        type="number"
                        min={1}
                        max={12}
                        value={ext.extendedMonths}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            extensions: p.extensions.map((it, i) =>
                              i === idx ? { ...it, extendedMonths: val } : it
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label="Hạn mới sau gia hạn"
                        type="date"
                        value={ext.extendedEndDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            endDate: val || p.endDate,
                            extensions: p.extensions.map((it, i) =>
                              i === idx ? { ...it, extendedEndDate: val } : it
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label="Lý do xin gia hạn"
                        placeholder="Lý do khách quan..."
                        value={ext.reason}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm((p) => ({
                            ...p,
                            extensions: p.extensions.map((it, i) =>
                              i === idx ? { ...it, reason: val } : it
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end pb-1">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            extensions: p.extensions.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        title="Xóa lần gia hạn"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* KHỐI 6: TỔ CHỨC CHỦ TRÌ & ĐƠN VỊ PHỐI HỢP / CHUYỂN GIAO NGOÀI TRƯỜNG */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <span>Tổ chức Chủ trì (Form F01)</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Tên tổ chức chủ trì"
                  value={form.hostOrganization.name}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      hostOrganization: { ...p.hostOrganization, name: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Thủ trưởng đơn vị"
                  value={form.hostOrganization.headName}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      hostOrganization: { ...p.hostOrganization, headName: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Email liên hệ"
                  value={form.hostOrganization.email}
                  error={fieldErrors['hostOrganization.email']}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      hostOrganization: { ...p.hostOrganization, email: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Điện thoại"
                  value={form.hostOrganization.phone}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      hostOrganization: { ...p.hostOrganization, phone: e.target.value },
                    }))
                  }
                />
              </div>
              <Input
                label="Địa chỉ cơ quan chủ trì"
                value={form.hostOrganization.address}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    hostOrganization: { ...p.hostOrganization, address: e.target.value },
                  }))
                }
              />
            </div>

            <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
                <Handshake className="w-3.5 h-3.5 text-teal-600" />
                <span>Đơn vị Phối hợp &amp; Tiếp nhận Chuyển giao Ứng dụng (Nếu có)</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Loại hình đơn vị đối tác"
                  value={form.partnerOrganization.organizationType}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      partnerOrganization: {
                        ...p.partnerOrganization,
                        organizationType: e.target.value,
                      },
                    }))
                  }
                  options={PARTNER_TYPE_OPTIONS}
                />
                <Input
                  label="Tên Doanh nghiệp / Bệnh viện / Sở ngành"
                  placeholder="VD: Bệnh viện Đa khoa Tỉnh Hòa Bình"
                  value={form.partnerOrganization.name}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      partnerOrganization: { ...p.partnerOrganization, name: e.target.value },
                    }))
                  }
                />
                <Input
                  label="Đại diện liên hệ đối tác"
                  value={form.partnerOrganization.contactPerson}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      partnerOrganization: {
                        ...p.partnerOrganization,
                        contactPerson: e.target.value,
                      },
                    }))
                  }
                />
                <Input
                  label="Điện thoại / Địa chỉ đối tác"
                  value={form.partnerOrganization.address}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      partnerOrganization: { ...p.partnerOrganization, address: e.target.value },
                    }))
                  }
                />
              </div>
              <Input
                label="Nội dung phối hợp thực nghiệm / chuyển giao kết quả"
                placeholder="VD: Thử nghiệm lâm sàng quy trình bào chế & chuyển giao phác đồ..."
                value={form.partnerOrganization.transferContent}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    partnerOrganization: {
                      ...p.partnerOrganization,
                      transferContent: e.target.value,
                    },
                  }))
                }
              />
            </div>
          </div>

          {/* KHỐI 7: ĐỘI NGŨ GIẢNG VIÊN / CHUYÊN GIA THỰC HIỆN */}
          <PersonSnapshotPicker
            label="Đội ngũ Giảng viên & Nghiên cứu viên thực hiện (Bắt buộc đúng 01 Chủ nhiệm)"
            items={form.members}
            onChange={(members) => setForm((p) => ({ ...p, members }))}
            personTypeFilter="lecturer"
            roleOptions={MEMBER_ROLES}
            defaultRole="thanh_vien"
            error={fieldErrors.members}
          />

          {/* KHỐI 8: NỘI DUNG THUYẾT MINH CHUYÊN MÔN CHUẨN ĐẠI HỌC */}
          <div className="p-4 rounded-xl border border-border bg-card space-y-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
              <BookOpenCheck className="w-3.5 h-3.5 text-primary" />
              <span>Nội dung Thuyết minh Chuyên môn (Chuẩn Biểu mẫu KHCN Đại học)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Textarea
                label="1. Tính cấp thiết & Tổng quan tình hình nghiên cứu"
                rows={2}
                placeholder="Khoảng trống nghiên cứu trong/ngoài nước và sự cần thiết đối với Nhà trường/địa phương..."
                value={form.thesisDetails.urgencyAndOverview}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    thesisDetails: { ...p.thesisDetails, urgencyAndOverview: e.target.value },
                  }))
                }
              />
              <Textarea
                label="2. Mục tiêu tổng quát & Mục tiêu cụ thể"
                rows={2}
                placeholder="Các mục tiêu khoa học và thực tiễn cần đạt được..."
                value={form.thesisDetails.objectives}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    thesisDetails: { ...p.thesisDetails, objectives: e.target.value },
                  }))
                }
              />
              <Textarea
                label="3. Đối tượng, Phạm vi & Cách tiếp cận / Phương pháp nghiên cứu"
                rows={2}
                placeholder="Phương pháp luận, mô hình thực nghiệm, khảo sát định lượng/định tính..."
                value={form.thesisDetails.methodology}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    thesisDetails: { ...p.thesisDetails, methodology: e.target.value },
                  }))
                }
              />
              <Textarea
                label="4. Hiệu quả Khoa học – Đào tạo – Kinh tế Xã hội dự kiến"
                rows={2}
                placeholder="Đóng góp học thuật, nâng cao chất lượng đào tạo và ứng dụng thực tế..."
                value={form.thesisDetails.expectedImpact}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    thesisDetails: { ...p.thesisDetails, expectedImpact: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          {/* KHỐI 9: SẢN PHẨM CAM KẾT ĐẦU RA (DẠNG I, II, III) */}
          <div className="p-4 rounded-xl border border-border bg-card space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-heading">
              Sản phẩm Khoa học cam kết theo Hợp đồng NCKH (Dạng I – II – III)
            </p>
            {[
              {
                key: 'scientific',
                label: 'Sản phẩm Dạng I · Công bố Khoa học (Bài báo ISI/Scopus, Tạp chí ISSN tính điểm HĐGSNN, Kỷ yếu ISBN)',
              },
              {
                key: 'training',
                label: 'Sản phẩm Dạng II · Đào tạo & SHTT (Giáo trình/Sách chuyên khảo, Sáng chế/GPHI, Hướng dẫn ThS/TS/SV NCKH)',
              },
              {
                key: 'application',
                label: 'Sản phẩm Dạng III · Ứng dụng & Chuyển giao (Phần mềm, quy trình công nghệ, mẫu vật, báo cáo tư vấn chính sách)',
              },
            ].map((out) => {
              const item = form.outputs[out.key];
              return (
                <div key={out.key} className="space-y-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(item?.enabled)}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          outputs: {
                            ...p.outputs,
                            [out.key]: { ...item, enabled: e.target.checked },
                          },
                        }))
                      }
                    />
                    <span>{out.label}</span>
                  </label>
                  {item?.enabled && (
                    <Input
                      placeholder={`Mô tả cụ thể số lượng & yêu cầu chất lượng (VD: 01 bài Scopus Q2 + 01 bài tạp chí trong nước)...`}
                      value={item.description || ''}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          outputs: {
                            ...p.outputs,
                            [out.key]: { ...item, description: e.target.value },
                          },
                        }))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>

          <CouncilEvaluationSection
            category="project"
            value={form.councilEvaluation}
            onChange={(councilEvaluation) => setForm((p) => ({ ...p, councilEvaluation }))}
            recordMembers={form.members}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Textarea
              label="Tóm tắt tổng hợp hồ sơ đề tài"
              rows={2}
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
            />
            <Textarea
              label="Từ khóa chuyên ngành"
              rows={2}
              placeholder="Cách nhau bởi dấu phẩy"
              value={form.keywords}
              onChange={(e) => setForm((p) => ({ ...p, keywords: e.target.value }))}
            />
          </div>

          <FormEvidenceSection
            refModule="M04"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Thuyết minh phê duyệt, Hợp đồng NCKH, Quyết định giao & Biên bản nghiệm thu (UC08)"
          />
        </form>
      </Modal>

      {/* DRAWER CHI TIẾT ĐỀ TÀI ĐẦY ĐỦ 100% THÔNG TIN + DUYỆT CHI 2 PHÍA + MINH CHỨNG */}
      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        size="xl"
        title={detailItem ? `${detailItem.code} – Chi tiết Hồ sơ Đề tài` : 'Chi tiết Đề tài'}
        subtitle={
          detailItem
            ? `${detailItem.recordCategory === 'nhiem_vu' ? 'Nhiệm vụ KHCN&ĐMST' : 'Đề tài KHCN&ĐMST'} · ${detailItem.level} · Năm học ${detailItem.academicYear || '—'}`
            : ''
        }
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            {detailItem?.budget !== null ? (
              <Button
                size="sm"
                variant={drawerTab === 'disbursement' ? 'outline' : 'secondary'}
                leftIcon={Wallet}
                onClick={() =>
                  setDrawerTab((t) => (t === 'disbursement' ? 'info' : 'disbursement'))
                }
              >
                {drawerTab === 'disbursement'
                  ? 'Xem toàn bộ thông tin đề tài'
                  : 'Duyệt chi phí & Giải ngân theo đợt'}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-2">
              {detailItem && !detailItem.deletedAt && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={QrCode}
                  onClick={() => {
                    setCertInitialType(
                      detailItem.refModule === 'M05' ? 'certificate' : 'decision'
                    );
                    setCertRecord(detailItem);
                  }}
                >
                  Chứng nhận / QĐ (QR)
                </Button>
              )}
              {canWrite && detailItem && !detailItem.deletedAt && detailItem.refModule !== 'M05' && (
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Pencil}
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    openEdit(target);
                  }}
                >
                  Chỉnh sửa hồ sơ
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setDetailItem(null)}>
                Đóng
              </Button>
            </div>
          </div>
        }
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            {/* Đầu trang Chi tiết: Các nhãn trạng thái + Tên Tiếng Việt & Tiếng Anh */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detailItem.status} />
                <Badge variant="indigo">
                  {detailItem.recordCategory === 'nhiem_vu'
                    ? 'Nhiệm vụ KHCN&ĐMST'
                    : 'Đề tài KHCN&ĐMST'}
                </Badge>
                <Badge variant="neutral">{detailItem.level}</Badge>
                {detailItem.budget !== null && (
                  <Badge variant={detailPayMeta.variant}>{detailPayMeta.label}</Badge>
                )}
                {detailItem.isSettlementLocked && (
                  <Badge variant="success">
                    <Lock className="w-3 h-3 mr-1 inline" />
                    Đã khóa quyết toán
                  </Badge>
                )}
              </div>
              <h3 className="text-base font-bold text-heading leading-snug">
                {detailItem.titleVi}
              </h3>
              {detailItem.titleEn && (
                <p className="text-xs text-muted-foreground italic">{detailItem.titleEn}</p>
              )}
            </div>

            {/* Thanh điều hướng bên trong Drawer */}
            <div
              className={`grid ${
                detailItem.budget !== null ? 'grid-cols-3' : 'grid-cols-2'
              } gap-1.5 p-1 rounded-xl bg-muted`}
            >
              <button
                type="button"
                onClick={() => setDrawerTab('info')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  drawerTab === 'info'
                    ? 'bg-card text-heading shadow-xs'
                    : 'text-muted-foreground hover:text-heading'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="truncate">Thông tin đầy đủ</span>
              </button>

              {detailItem.budget !== null && (
                <button
                  type="button"
                  onClick={() => setDrawerTab('disbursement')}
                  className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    drawerTab === 'disbursement'
                      ? 'bg-card text-heading shadow-xs'
                      : 'text-muted-foreground hover:text-heading'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="truncate">Chi trả ({detailPaidPct}%)</span>
                  {detailItem.pendingConfirmCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setDrawerTab('evidence')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  drawerTab === 'evidence'
                    ? 'bg-card text-heading shadow-xs'
                    : 'text-muted-foreground hover:text-heading'
                }`}
              >
                <Paperclip className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="truncate">
                  Minh chứng ({detailItem.mediaSummary?.totalCount ?? 'UC08'})
                </span>
              </button>
            </div>

            {drawerTab === 'disbursement' ? (
              <ProjectDisbursementPanel
                refModule={detailItem.refModule || 'M04'}
                project={detailItem}
                onProjectSynced={() =>
                  refreshDetailItem(detailItem._id, detailItem.refModule || 'M04')
                }
              />
            ) : drawerTab === 'evidence' ? (
              <div className="space-y-2.5">
                <h4 className="font-bold text-heading uppercase">
                  Tệp minh chứng &amp; Liên kết lưu trữ đám mây (UC08)
                </h4>
                <EvidenceManager
                  refModule={detailItem.refModule || 'M04'}
                  refId={detailItem._id}
                  canEdit={canEditDetailEvidence}
                />
              </div>
            ) : (
              /* TAB 1: HIỂN THỊ ĐẦY ĐỦ 100% TOÀN BỘ THÔNG TIN CỦA ĐỀ TÀI */
              <div className="space-y-5">
                <QuickMediaStrip
                  variant="showcase"
                  mediaSummary={detailItem.mediaSummary}
                  onOpenAllEvidence={() => setDrawerTab('evidence')}
                />

                <ProposalWorkflowPanel
                  record={detailItem}
                  refModule={detailItem.refModule || 'M04'}
                  onFacultyReview={async (id, payload) => {
                    try {
                      const api =
                        detailItem.refModule === 'M05' ? studentProjectsApi : projectsApi;
                      const res = await api.facultyReview(id, payload);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      await refreshDetailItem(id, detailItem.refModule || 'M04');
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  onOfficeApprove={async (id, payload) => {
                    try {
                      const api =
                        detailItem.refModule === 'M05' ? studentProjectsApi : projectsApi;
                      const res = await api.officeApprove(id, payload);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      await refreshDetailItem(id, detailItem.refModule || 'M04');
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  onToggleLock={async (id) => {
                    try {
                      const api =
                        detailItem.refModule === 'M05' ? studentProjectsApi : projectsApi;
                      const res = await api.toggleLock(id);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      await refreshDetailItem(id, detailItem.refModule || 'M04');
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                />

                {/* 1. Tóm tắt Kinh phí & Tiến độ Chi trả ngay trên đầu */}
                {detailItem.budget !== null && (
                  <div className="p-3.5 rounded-2xl border border-border bg-surface-subtle space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-primary text-[11px] inline-flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Tài chính &amp; Đã chi trả kinh phí</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('disbursement')}
                        className="text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        Quản lý đơn duyệt chi &amp; Xác nhận 2 phía →
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-card border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Tổng kinh phí đề tài</p>
                        <p className="text-xs font-extrabold text-heading tabular-nums mt-0.5">
                          {formatCurrencyVND(detailBudget)}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-card border border-border">
                        <p className="text-[10.5px] text-muted-foreground">
                          Đã chi trả ({detailPaidPct}%)
                        </p>
                        <p className="text-xs font-extrabold text-primary tabular-nums mt-0.5">
                          {formatCurrencyVND(detailDisbursed)}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-card border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Đã xác nhận 2 phía</p>
                        <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                          {formatCurrencyVND(detailConfirmed)}
                        </p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-card border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Còn lại chưa chi</p>
                        <p className="text-xs font-extrabold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                          {formatCurrencyVND(detailRemaining)}
                        </p>
                      </div>
                    </div>

                    {(Number(detailItem.counterpartBudget) > 0 || Number(detailItem.schoolBudget) > 0) && (
                      <div className="pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-muted-foreground">
                          Ngân sách Trường cấp:{' '}
                          <strong className="text-heading tabular-nums">
                            {formatCurrencyVND(
                              detailItem.schoolBudget ??
                                Math.max(0, detailBudget - (Number(detailItem.counterpartBudget) || 0))
                            )}
                          </strong>
                        </span>
                        {Number(detailItem.counterpartBudget) > 0 && (
                          <span className="text-teal-700 dark:text-teal-300 font-semibold">
                            Kinh phí đối ứng / tài trợ:{' '}
                            <strong className="tabular-nums">
                              {formatCurrencyVND(detailItem.counterpartBudget)}
                            </strong>
                            {detailItem.counterpartSource ? ` (${detailItem.counterpartSource})` : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 2. Thông tin Hợp đồng NCKH, Quyết định Giao đề tài, Thời hạn & Giữa kỳ */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                      <FileSignature className="w-3.5 h-3.5 text-primary" />
                      <span>Hợp đồng NCKH, Quyết định Giao &amp; Thời hạn Thực hiện</span>
                    </h4>
                    {detailItem.midtermReportStatus && (
                      <Badge
                        variant={
                          MIDTERM_STATUS_META[detailItem.midtermReportStatus]?.variant || 'neutral'
                        }
                      >
                        {MIDTERM_STATUS_META[detailItem.midtermReportStatus]?.label ||
                          detailItem.midtermReportStatus}
                      </Badge>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <p className="text-muted-foreground">Mã số đề tài</p>
                      <p className="font-mono font-bold text-primary mt-0.5">{detailItem.code}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Số Hợp đồng NCKH</p>
                      <p className="font-mono font-semibold text-heading mt-0.5">
                        {detailItem.contractNumber || 'Chưa ký hợp đồng'}
                        {detailItem.contractSignedDate
                          ? ` (${formatDateVN(detailItem.contractSignedDate)})`
                          : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Quyết định giao nhiệm vụ</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.assignmentDecisionNo ||
                          detailItem.proposalWorkflow?.officialDecisionNo ||
                          '—'}
                        {detailItem.assignmentDecisionDate
                          ? ` (${formatDateVN(detailItem.assignmentDecisionDate)})`
                          : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Khoa / Viện chủ trì</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.unitId?.name
                          ? `${detailItem.unitId.code ? `${detailItem.unitId.code} – ` : ''}${detailItem.unitId.name}`
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Lĩnh vực Khoa học &amp; Công nghệ</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.field || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Thời hạn &amp; Mốc thực hiện</p>
                      <p className="font-semibold text-heading mt-0.5 tabular-nums">
                        {detailItem.durationMonths || 12} tháng ({formatDateVN(detailItem.startDate)} →{' '}
                        {formatDateVN(detailItem.endDate)})
                      </p>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <p className="text-muted-foreground mb-1">Loại hình nghiên cứu</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(detailItem.researchTypes || []).length > 0 ? (
                          detailItem.researchTypes.map((rt) => (
                            <Badge key={rt} variant="indigo">
                              {RESEARCH_TYPE_LABELS[rt] || rt}
                            </Badge>
                          ))
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {(detailItem.extensions || []).length > 0 && (
                    <div className="pt-2.5 border-t border-border/70 space-y-1.5">
                      <p className="font-bold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Lịch sử Phụ lục Gia hạn Tiến độ ({detailItem.extensions.length} lần)</span>
                      </p>
                      <ul className="space-y-1.5">
                        {detailItem.extensions.map((ext, i) => (
                          <li
                            key={i}
                            className="px-3 py-2 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-bold text-heading">
                                Gia hạn lần {ext.extensionNo || i + 1} (+{ext.extendedMonths} tháng)
                              </span>
                              {ext.decisionNo ? ` · Số VB: ${ext.decisionNo}` : ''}
                              {ext.reason ? ` — ${ext.reason}` : ''}
                            </div>
                            <span className="font-mono font-semibold text-amber-800 dark:text-amber-300">
                              Hạn mới: {formatDateVN(ext.extendedEndDate)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* 3. Tổ chức Chủ trì & Đơn vị Phối hợp / Chuyển giao Ứng dụng */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-2xl border border-border bg-card space-y-2">
                    <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-primary" />
                      <span>Tổ chức Chủ trì (Form F01)</span>
                    </h4>
                    <p className="font-semibold text-heading">
                      {detailItem.hostOrganization?.name || 'Trường Đại học Victoria Hòa Bình'}
                    </p>
                    <p className="text-muted-foreground">
                      Thủ trưởng: <strong className="text-foreground">{detailItem.hostOrganization?.headName || 'Hiệu trưởng'}</strong>
                    </p>
                    <p className="text-muted-foreground">
                      {[
                        detailItem.hostOrganization?.email,
                        detailItem.hostOrganization?.phone,
                        detailItem.hostOrganization?.address,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'TP. Hòa Bình, Tỉnh Hòa Bình'}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl border border-border bg-card space-y-2">
                    <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                      <Handshake className="w-3.5 h-3.5 text-teal-600" />
                      <span>Đơn vị Phối hợp &amp; Tiếp nhận Chuyển giao</span>
                    </h4>
                    {detailItem.partnerOrganization?.name ? (
                      <>
                        <p className="font-semibold text-heading">
                          {detailItem.partnerOrganization.name}
                        </p>
                        {detailItem.partnerOrganization.transferContent && (
                          <p className="text-foreground">
                            {detailItem.partnerOrganization.transferContent}
                          </p>
                        )}
                        <p className="text-muted-foreground">
                          {[
                            detailItem.partnerOrganization.contactPerson,
                            detailItem.partnerOrganization.phone,
                            detailItem.partnerOrganization.address,
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Đối tác phối hợp thực nghiệm & ứng dụng'}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        Đề tài nghiên cứu nội bộ tại Trường (không gắn đơn vị đối tác bên ngoài).
                      </p>
                    )}
                  </div>
                </div>

                {/* 4. Danh sách Thành viên thực hiện (Snapshot đầy đủ) */}
                <div className="space-y-2">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    <span>Thành viên thực hiện đề tài ({(detailItem.members || []).length} người)</span>
                  </h4>
                  <ul className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
                    {(detailItem.members || []).map((m, i) => (
                      <li
                        key={i}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-heading">
                            {formatPersonWithDegree(m.academicDegree, m.fullName)}
                            {m.code && (
                              <span className="ml-1.5 font-mono text-[11px] font-semibold text-primary">
                                ({m.code})
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {[m.unitName, m.email, m.phone].filter(Boolean).join(' · ') ||
                              'Nhân sự tham gia thực hiện'}
                          </p>
                        </div>
                        <Badge variant={m.role === 'chu_nhiem' ? 'indigo' : 'neutral'}>
                          {MEMBER_ROLES.find((r) => r.value === m.role)?.label || m.role}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* 5. Nội dung Thuyết minh Chuyên môn & Sản phẩm Cam kết Dạng I – II – III */}
                {(detailItem.thesisDetails?.urgencyAndOverview ||
                  detailItem.thesisDetails?.objectives ||
                  detailItem.thesisDetails?.methodology ||
                  detailItem.thesisDetails?.expectedImpact) && (
                  <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                    <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                      <BookOpenCheck className="w-3.5 h-3.5 text-primary" />
                      <span>Nội dung Thuyết minh Khoa học (Tính cấp thiết, Mục tiêu &amp; Phương pháp)</span>
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {detailItem.thesisDetails?.urgencyAndOverview && (
                        <div className="p-3 rounded-xl bg-surface-subtle border border-border/70">
                          <p className="font-bold text-heading mb-1">1. Tính cấp thiết &amp; Tổng quan</p>
                          <p className="text-foreground leading-relaxed">
                            {detailItem.thesisDetails.urgencyAndOverview}
                          </p>
                        </div>
                      )}
                      {detailItem.thesisDetails?.objectives && (
                        <div className="p-3 rounded-xl bg-surface-subtle border border-border/70">
                          <p className="font-bold text-heading mb-1">2. Mục tiêu nghiên cứu</p>
                          <p className="text-foreground leading-relaxed">
                            {detailItem.thesisDetails.objectives}
                          </p>
                        </div>
                      )}
                      {detailItem.thesisDetails?.methodology && (
                        <div className="p-3 rounded-xl bg-surface-subtle border border-border/70">
                          <p className="font-bold text-heading mb-1">3. Cách tiếp cận &amp; Phương pháp</p>
                          <p className="text-foreground leading-relaxed">
                            {detailItem.thesisDetails.methodology}
                          </p>
                        </div>
                      )}
                      {detailItem.thesisDetails?.expectedImpact && (
                        <div className="p-3 rounded-xl bg-surface-subtle border border-border/70">
                          <p className="font-bold text-heading mb-1">4. Hiệu quả KH – ĐT – KT-XH</p>
                          <p className="text-foreground leading-relaxed">
                            {detailItem.thesisDetails.expectedImpact}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl border border-border bg-card space-y-2.5">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Sản phẩm Cam kết Đầu ra theo Hợp đồng NCKH (Dạng I – II – III)</span>
                  </h4>
                  <div className="space-y-2">
                    {[
                      { key: 'scientific', label: 'Sản phẩm Dạng I · Công bố Khoa học' },
                      { key: 'training', label: 'Sản phẩm Dạng II · Đào tạo & SHTT' },
                      { key: 'application', label: 'Sản phẩm Dạng III · Ứng dụng & Chuyển giao' },
                    ].map((out) => {
                      const o = detailItem.outputs?.[out.key];
                      const active = Boolean(o?.enabled || o?.description);
                      return (
                        <div
                          key={out.key}
                          className="px-3 py-2 rounded-xl bg-surface-subtle border border-border/70 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-heading">{out.label}</p>
                            <p className="text-muted-foreground mt-0.5">
                              {active
                                ? o?.description || 'Đã đăng ký thực hiện'
                                : 'Không đăng ký nhóm sản phẩm này'}
                            </p>
                          </div>
                          <Badge variant={active ? 'success' : 'neutral'}>
                            {active ? 'Có đăng ký' : 'Không'}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Hội đồng đánh giá & Kết quả nghiệm thu đầy đủ (UC11) */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-bold text-heading uppercase">
                      Hội đồng đánh giá &amp; Nghiệm thu (UC11)
                    </h4>
                    {detailItem.councilEvaluation?.gradeLabel ? (
                      <Badge variant="success">
                        {detailItem.councilEvaluation.averageScore ?? '—'} điểm ·{' '}
                        {detailItem.councilEvaluation.gradeLabel}
                      </Badge>
                    ) : (
                      <Badge variant="neutral">Chưa họp Hội đồng nghiệm thu</Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border/70">
                    <div>
                      <p className="text-[10.5px] text-muted-foreground">Số Quyết định HĐ</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.councilEvaluation?.decisionNumber || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-muted-foreground">Ngày Quyết định</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {formatDateVN(detailItem.councilEvaluation?.decisionDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-muted-foreground">Điểm trung bình</p>
                      <p className="font-extrabold text-primary tabular-nums mt-0.5">
                        {detailItem.councilEvaluation?.averageScore !== null &&
                        detailItem.councilEvaluation?.averageScore !== undefined
                          ? `${detailItem.councilEvaluation.averageScore} / 100`
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-muted-foreground">Xếp loại nghiệm thu</p>
                      <p className="font-bold text-heading mt-0.5">
                        {detailItem.councilEvaluation?.gradeLabel || '—'}
                      </p>
                    </div>
                  </div>

                  {(detailItem.councilEvaluation?.members || []).length > 0 && (
                    <ul className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                      {detailItem.councilEvaluation.members.map((cm, idx) => (
                        <li
                          key={idx}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-surface-subtle/50"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-heading">
                              {formatPersonWithDegree(cm.academicDegree, cm.fullName)}
                              {cm.unitName ? (
                                <span className="font-normal text-muted-foreground">
                                  {' '}
                                  · {cm.unitName}
                                </span>
                              ) : null}
                            </p>
                            {cm.comment && (
                              <p className="text-[11px] text-muted-foreground italic mt-0.5">
                                “{cm.comment}”
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {cm.score !== null && cm.score !== undefined && (
                              <Badge variant="success" className="tabular-nums">
                                {cm.score} đ
                              </Badge>
                            )}
                            <Badge variant="indigo">
                              {COUNCIL_ROLE_LABELS[cm.role] || cm.role}
                            </Badge>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {detailItem.status === 'da_nghiem_thu' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={Award}
                        onClick={() => {
                          setCertInitialType('certificate');
                          setCertRecord(detailItem);
                        }}
                      >
                        Xuất Giấy chứng nhận (PDF / QR)
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={QrCode}
                        onClick={() => {
                          setCertInitialType('minutes');
                          setCertRecord(detailItem);
                        }}
                      >
                        Xuất Biên bản &amp; Bảng điểm HĐ
                      </Button>
                    </div>
                  )}

                  {detailItem.councilEvaluation?.notes && (
                    <p className="text-muted-foreground">
                      <strong className="text-heading">Nhận xét Hội đồng:</strong>{' '}
                      {detailItem.councilEvaluation.notes}
                    </p>
                  )}
                </div>

                {/* 7. Tóm tắt nội dung, Từ khóa & Dấu vết thời gian */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                  <h4 className="font-bold text-heading uppercase">
                    Tóm tắt Nội dung &amp; Từ khóa nghiên cứu
                  </h4>
                  <p className="text-foreground leading-relaxed whitespace-pre-line">
                    {detailItem.summary || 'Chưa cập nhật tóm tắt nội dung đề tài.'}
                  </p>

                  {keywordTags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-muted-foreground font-semibold mr-1">Từ khóa:</span>
                      {keywordTags.map((kw) => (
                        <Badge key={kw} variant="neutral">
                          {kw}
                        </Badge>
                      ))}
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                    <span>Khởi tạo: {formatDateTimeVN(detailItem.createdAt)}</span>
                    <span>Cập nhật gần nhất: {formatDateTimeVN(detailItem.updatedAt)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      <OnlineProposalModal
        open={proposalModalOpen}
        onClose={() => setProposalModalOpen(false)}
        refModule="M04"
        fieldOptions={fieldOptions}
        levelOptions={levelOptions}
        onSubmitProposal={async (payload) => {
          const res = await projectsApi.propose(payload);
          queryClient.invalidateQueries({ queryKey: ['projects'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
          return res;
        }}
      />

      <CertificateAndDecisionModal
        open={Boolean(certRecord)}
        onClose={() => setCertRecord(null)}
        record={certRecord}
        refModule={certRecord?.refModule || 'M04'}
        initialDocType={certInitialType}
      />

      <ExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Nhập danh sách Đề tài & Nhiệm vụ KHCN từ Excel (UC09)"
        templateEndpoint="/projects/excel/template"
        previewEndpoint="/projects/excel/preview"
        importEndpoint="/projects/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['projects'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm đề tài KHCN (UC07)"
        description={`Đánh dấu xóa đề tài "${deletingItem?.titleVi}" (${deletingItem?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
