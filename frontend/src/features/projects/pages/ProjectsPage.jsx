import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  FolderKanban,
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
  unitId: '',
  hostOrganization: {
    name: 'Trường Đại học Victoria Hòa Bình',
    phone: '',
    email: '',
    address: '',
    headName: '',
  },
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
  const [actorGroup, setActorGroup] = useUrlState(
    'actor',
    isFacultyLeader ? 'all' : 'lecturer'
  );
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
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

  const effectiveActorGroup = actorGroup || (isFacultyLeader ? 'all' : 'lecturer');

  const projectsQuery = useQuery({
    queryKey: [
      'projects',
      {
        page,
        limit,
        keyword: debouncedKw,
        actorGroup: effectiveActorGroup,
        viewScope: isLecturer ? viewScope : '',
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
      unitId: row.unitId?._id || row.unitId || '',
      hostOrganization: {
        name: row.hostOrganization?.name || 'Trường Đại học Victoria Hòa Bình',
        phone: row.hostOrganization?.phone || '',
        email: row.hostOrganization?.email || '',
        address: row.hostOrganization?.address || '',
        headName: row.hostOrganization?.headName || '',
      },
      members: row.members || [],
      councilEvaluation: row.councilEvaluation || {},
      outputs: {
        scientific: row.outputs?.scientific || { enabled: false, description: '' },
        training: row.outputs?.training || { enabled: false, description: '' },
        application: row.outputs?.application || { enabled: false, description: '' },
      },
      budget: row.budget ? String(row.budget) : '',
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
      const payload = {
        ...form,
        unitId: form.unitId || null,
        budget: Number(form.budget || 0),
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
      header: 'Mã đề tài',
      render: (r) => {
        const isStuRow = r.refModule === 'M05' || r.actorGroup === 'student';
        return (
          <div className="space-y-1">
            <span className="font-mono font-bold text-primary block">{r.code}</span>
            <Badge variant={isStuRow ? 'success' : 'neutral'} className="text-[10px]">
              {isStuRow
                ? 'Sinh viên · NCKH'
                : r.recordCategory === 'nhiem_vu'
                  ? 'Giảng viên · Nhiệm vụ'
                  : 'Giảng viên · Đề tài'}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'titleVi',
      header: 'Tên đề tài / Nhiệm vụ KHCN',
      render: (r) => {
        const leader = (r.members || []).find((m) => m.role === 'chu_nhiem');
        return (
          <div className="max-w-md">
            <p className="font-semibold text-heading line-clamp-2">{r.titleVi}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Chủ nhiệm:{' '}
              <strong className="text-foreground">
                {leader ? formatPersonWithDegree(leader.academicDegree, leader.fullName) : '—'}
              </strong>
              {r.unitId?.name ? ` · ${r.unitId.name}` : ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'level',
      header: 'Cấp / Năm học',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-heading">{r.level}</p>
          <p className="text-muted-foreground">{r.academicYear}</p>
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
      <PageHeader
        code="M04 · F01"
        title={
          isLecturer
            ? `Đề tài & Nhiệm vụ KHCN – ${user?.unit?.name || 'Khoa'}`
            : isFacultyLeader
              ? `Đề tài NCKH Khoa (Giảng viên & Sinh viên) – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Đề tài & Nhiệm vụ KHCN&ĐMST'
        }
        description={
          isLecturer
            ? 'Theo dõi các đề tài nghiên cứu khoa học trong Khoa và đề tài bản thân trực tiếp tham gia, đính kèm minh chứng tiến độ và xác nhận nhận kinh phí 2 phía.'
            : isFacultyLeader
              ? 'Giám sát danh mục đề tài nghiên cứu khoa học của Giảng viên và Sinh viên thuộc phạm vi Khoa/Viện, tiến độ nghiệm thu, giải ngân kinh phí và xuất báo cáo.'
              : 'Quản lý đề tài, nhiệm vụ KHCN các cấp, hội đồng nghiệm thu (UC11), duyệt chi phí & giải ngân theo đợt xác nhận 2 phía.'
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
                          actorGroup: effectiveActorGroup,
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
                Gửi đề xuất đề tài trực tuyến
              </Button>
            )}
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm đề tài / nhiệm vụ
              </Button>
            )}
          </>
        }
      />

      {/* Thanh Tab Phân nhóm & Tab Đơn duyệt chi phí tập trung */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5 shrink-0">
        <div role="tablist" aria-label="Phân nhóm hồ sơ Đề tài M04" className="vhb-chip-scroll">
          {[
            { value: '', label: 'Tất cả hồ sơ', icon: FolderKanban },
            { value: 'de_tai', label: 'Đề tài KHCN&ĐMST' },
            { value: 'nhiem_vu', label: 'Nhiệm vụ KHCN&ĐMST' },
            { value: 'disbursements', label: 'Đơn duyệt chi & Giải ngân', icon: Wallet },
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
          allowModuleFilter={isFacultyLeader || canFilterByUnit}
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
            searchPlaceholder="Tìm theo mã, tên đề tài hoặc tên chủ nhiệm (hỗ trợ gõ không dấu)..."
            hasActiveFilters={Boolean(
              statusFilter ||
                proposalStageFilter ||
                paymentStatusFilter ||
                unitFilter ||
                effectiveActorGroup !== (isFacultyLeader ? 'all' : 'lecturer') ||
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
              setActorGroup(isFacultyLeader ? 'all' : 'lecturer');
              setViewScope('faculty');
              setStatusFilter('');
              setProposalStageFilter('');
              setPaymentStatusFilter('');
              setUnitFilter('');
              setSortBy('updated_desc');
              setPage(1);
            }}
            filters={[
              {
                key: 'actorGroup',
                label: 'Đối tượng đề tài',
                placeholder: 'Tất cả (Giảng viên & Sinh viên)',
                value: effectiveActorGroup === 'all' ? '' : effectiveActorGroup,
                onChange: (v) => {
                  setActorGroup(v || 'all');
                  if (v === 'student' && categoryTab) setCategoryTab('');
                  setPage(1);
                },
                options: [
                  { value: 'lecturer', label: 'Đề tài Giảng viên (M04)' },
                  { value: 'student', label: 'Đề tài Sinh viên (M05)' },
                ],
              },
              ...(isLecturer
                ? [
                    {
                      key: 'viewScope',
                      label: 'Phạm vi trong Khoa',
                      placeholder: 'Tất cả đề tài trong Khoa',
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

      {/* MODAL FORM F01 THÊM / CẬP NHẬT ĐỀ TÀI */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Cập nhật đề tài: ${editingItem.code}`
            : 'Thêm mới Đề tài / Nhiệm vụ KHCN (Form F01)'
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu đề tài (F01)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Phân nhóm"
              value={form.recordCategory}
              onChange={(e) => {
                const cat = e.target.value;
                setForm((p) => ({ ...p, recordCategory: cat }));
                if (!editingItem) suggestCode(cat, form.unitId);
              }}
              options={[
                { value: 'de_tai', label: 'Đề tài KHCN&ĐMST' },
                { value: 'nhiem_vu', label: 'Nhiệm vụ KHCN&ĐMST' },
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
                  : [{ value: 'Cấp Trường', label: 'Cấp Trường' }]
              }
            />

            <Select
              label="Trạng thái"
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
              placeholder="Nhập tên chính thức theo quyết định giao đề tài..."
            />
            <Input
              label="Tên đề tài tiếng Anh"
              value={form.titleEn}
              onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
              placeholder="English title (optional)..."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Đơn vị quản lý"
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
              label="Năm học"
              value={form.academicYear}
              onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
              placeholder="2026-2027"
            />
            <CurrencyInput
              label="Kinh phí duyệt"
              value={form.budget}
              onValueChange={(val) => setForm((p) => ({ ...p, budget: val }))}
              error={fieldErrors.budget}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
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
                label="Đến ngày"
                type="date"
                value={form.endDate}
                onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
                error={fieldErrors.endDate}
              />
            </div>
            <div className="sm:col-span-6">
              <span className="block text-[13px] font-semibold text-heading mb-1.5">
                Loại hình nghiên cứu (chọn nhiều)
              </span>
              <div className="flex flex-wrap gap-2">
                {RESEARCH_TYPE_ITEMS.map((rt) => {
                  const active = form.researchTypes.includes(rt.value);
                  return (
                    <button
                      key={rt.value}
                      type="button"
                      onClick={() => toggleResearchType(rt.value)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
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

          <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-heading">
              Tổ chức chủ trì (F01)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <Input
                label="Tên tổ chức"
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
                label="Email"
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
              <Input
                label="Địa chỉ"
                value={form.hostOrganization.address}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    hostOrganization: { ...p.hostOrganization, address: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          <PersonSnapshotPicker
            label="Thành viên thực hiện đề tài (Bắt buộc đúng 01 Chủ nhiệm)"
            items={form.members}
            onChange={(members) => setForm((p) => ({ ...p, members }))}
            roleOptions={MEMBER_ROLES}
            defaultRole="thanh_vien"
            error={fieldErrors.members}
          />

          <div className="p-4 rounded-xl border border-border bg-card space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-heading">
              Đăng ký sản phẩm của đề tài (Bật Có để nhập mô tả chi tiết)
            </p>
            {[
              { key: 'scientific', label: 'Sản phẩm Khoa học (bài báo, sách...)' },
              { key: 'training', label: 'Sản phẩm Đào tạo (hướng dẫn SV, học viên...)' },
              { key: 'application', label: 'Sản phẩm Ứng dụng / Chuyển giao' },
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
                      placeholder={`Nhập mô tả chi tiết cho ${out.label.toLowerCase()}...`}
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
              label="Tóm tắt nội dung đề tài"
              rows={2}
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
            />
            <Textarea
              label="Từ khóa"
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
            title="Thuyết minh, Quyết định giao đề tài & Biên bản nghiệm thu (UC08)"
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
                <span className="truncate">Minh chứng (UC08)</span>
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
                        <p className="text-[10.5px] text-muted-foreground">Kinh phí được duyệt</p>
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
                  </div>
                )}

                {/* 2. Thông tin Quản lý, Thời gian & Loại hình nghiên cứu */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    <span>Thông tin Quản lý &amp; Thời gian thực hiện</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-muted-foreground">Mã số hồ sơ</p>
                      <p className="font-mono font-bold text-primary mt-0.5">{detailItem.code}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Đơn vị / Khoa quản lý</p>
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
                      <p className="text-muted-foreground">Năm học · Thời gian thực hiện</p>
                      <p className="font-semibold text-heading mt-0.5 tabular-nums">
                        {detailItem.academicYear || '—'} ({formatDateVN(detailItem.startDate)} →{' '}
                        {formatDateVN(detailItem.endDate)})
                      </p>
                    </div>
                    <div className="sm:col-span-2">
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
                </div>

                {/* 3. Tổ chức Chủ trì (Form F01) */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-2.5">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-primary" />
                    <span>Tổ chức Chủ trì (Form F01)</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <p className="text-muted-foreground">Tên tổ chức chủ trì</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.hostOrganization?.name || 'Trường Đại học Victoria Hòa Bình'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Thủ trưởng đơn vị</p>
                      <p className="font-semibold text-heading mt-0.5">
                        {detailItem.hostOrganization?.headName || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Email liên hệ</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {detailItem.hostOrganization?.email || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Điện thoại &amp; Địa chỉ</p>
                      <p className="font-medium text-foreground mt-0.5">
                        {[
                          detailItem.hostOrganization?.phone,
                          detailItem.hostOrganization?.address,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                    </div>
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

                {/* 5. Sản phẩm đăng ký của đề tài (Khoa học / Đào tạo / Ứng dụng) */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-2.5">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Sản phẩm đăng ký của đề tài</span>
                  </h4>
                  <div className="space-y-2">
                    {[
                      { key: 'scientific', label: 'Sản phẩm Khoa học' },
                      { key: 'training', label: 'Sản phẩm Đào tạo' },
                      { key: 'application', label: 'Sản phẩm Ứng dụng / Chuyển giao' },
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
