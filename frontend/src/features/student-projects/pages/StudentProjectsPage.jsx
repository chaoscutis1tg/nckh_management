import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  FileText,
  GraduationCap,
  Lock,
  Paperclip,
  Pencil,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import {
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
import {
  DisbursementRequestsTabView,
  ProjectDisbursementPanel,
  ProjectPaymentProgressCell,
} from '../../projects/components/DisbursementWorkspace.jsx';
import {
  PAYMENT_STATUS_FILTER_OPTIONS,
  PROJECT_PAYMENT_STATUS_META,
  PROJECT_SORT_OPTIONS,
} from '../../projects/lib/disbursementMeta.js';
import { studentProjectsApi } from '../api/studentProjects.api.js';

const STATUS_OPTIONS = [
  { value: 'de_xuat', label: 'Đề xuất' },
  { value: 'thuyet_minh', label: 'Thuyết minh' },
  { value: 'dang_thuc_hien', label: 'Đang thực hiện' },
  { value: 'tam_dung', label: 'Tạm dừng' },
  { value: 'huy_bo', label: 'Hủy bỏ' },
  { value: 'da_nghiem_thu', label: 'Đã nghiệm thu' },
];

const SCHOOL_AWARDS = [
  { value: '', label: '-- Chưa xét / Không có --' },
  { value: 'nhat', label: 'Giải Nhất' },
  { value: 'nhi', label: 'Giải Nhì' },
  { value: 'ba', label: 'Giải Ba' },
  { value: 'khuyen_khich', label: 'Khuyến khích' },
  { value: 'khong_dat', label: 'Không đạt giải' },
];

const EXTERNAL_AWARDS = [
  ...SCHOOL_AWARDS,
  { value: 'khong_tham_du', label: 'Không được chọn tham dự' },
];

const AWARD_TEXT = {
  nhat: 'Giải Nhất',
  nhi: 'Giải Nhì',
  ba: 'Giải Ba',
  khuyen_khich: 'Khuyến khích',
  khong_dat: 'Không đạt giải',
  khong_tham_du: 'Không tham dự',
};

const TYPE_LABELS = {
  de_tai_nckh: 'Đề tài NCKH Sinh viên',
  khoi_nghiep: 'Dự án Khởi nghiệp SV',
  khac: 'Hoạt động NCKH SV khác',
};

const COUNCIL_ROLE_LABELS = {
  chu_tich: 'Chủ tịch Hội đồng',
  phan_bien_1: 'Ủy viên Phản biện 1',
  phan_bien_2: 'Ủy viên Phản biện 2',
  uy_vien: 'Ủy viên',
  thu_ky: 'Ủy viên Thư ký',
};

const emptyForm = () => ({
  code: '',
  titleVi: '',
  titleEn: '',
  field: 'Khoa học kỹ thuật và công nghệ',
  projectType: 'de_tai_nckh',
  status: 'dang_thuc_hien',
  academicYear: '2026-2027',
  unitId: '',
  members: [],
  supervisors: [],
  councilEvaluation: {
    decisionNumber: '',
    decisionDate: '',
    members: [],
    averageScore: '',
    gradeCode: '',
    gradeLabel: '',
    notes: '',
  },
  awards: {
    schoolAward: '',
    ministryAward: '',
    eurekaAward: '',
    otherAward: '',
  },
  outputsText: '',
  budget: '',
  summary: '',
  keywords: '',
});

export default function StudentProjectsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isStudent = user?.role === 'student';
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  // Tab: '' | 'de_tai_nckh' | 'khoi_nghiep' | 'khac' | 'disbursements'
  const [typeTab, setTypeTab] = useUrlState('type', '');
  const isDisbursementTab = typeTab === 'disbursements';

  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [statusFilter, setStatusFilter] = useUrlState('status', '');
  const [proposalStageFilter, setProposalStageFilter] = useUrlState('pstage', '');
  const [paymentStatusFilter, setPaymentStatusFilter] = useUrlState('pay', '');
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [sortBy, setSortBy] = useUrlState('sort', 'updated_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [proposalModalOpen, setProposalModalOpen] = useState(false);
  const [certRecord, setCertRecord] = useState(null);
  const [certInitialType, setCertInitialType] = useState('certificate');
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [drawerTab, setDrawerTab] = useState('info');
  const [deletingItem, setDeletingItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const fieldsQuery = useQuery({
    queryKey: ['catalogs', 'linh_vuc'],
    queryFn: () => catalogsApi.listItems({ all: 'true', type: 'linh_vuc', activeOnly: 'true' }),
  });

  const listQuery = useQuery({
    queryKey: [
      'student-projects',
      {
        page,
        limit,
        keyword: debouncedKw,
        projectType: isDisbursementTab ? '' : typeTab,
        unitId: unitFilter,
        status: statusFilter,
        proposalStage: proposalStageFilter,
        paymentStatus: paymentStatusFilter,
        viewScope: isStudent || isLecturer ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    enabled: !isDisbursementTab,
    queryFn: () =>
      studentProjectsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        projectType: !isDisbursementTab && typeTab ? typeTab : undefined,
        unitId: unitFilter || undefined,
        status: statusFilter || undefined,
        proposalStage: proposalStageFilter || undefined,
        paymentStatus: paymentStatusFilter || undefined,
        viewScope: (isStudent || isLecturer) && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));
  const fieldOptions = (fieldsQuery.data?.data || []).map((f) => ({
    value: f.name,
    label: f.name,
  }));

  const refreshDetailItem = async (id = detailItem?._id) => {
    if (!id) return;
    try {
      const res = await studentProjectsApi.getById(id);
      if (res?.data) setDetailItem(res.data);
    } catch {
      // ignore
    }
  };

  const openStudentProjectDetail = async (rowOrId, defaultInnerTab = 'info') => {
    setDrawerTab(defaultInnerTab);
    if (typeof rowOrId === 'string') {
      try {
        const res = await studentProjectsApi.getById(rowOrId);
        if (res?.data) setDetailItem(res.data);
      } catch (err) {
        toast.error(err.message);
      }
    } else {
      setDetailItem(rowOrId);
    }
  };

  const suggestCode = async (uId = form.unitId) => {
    try {
      const unitObj = units.find((u) => u._id === uId);
      const res = await studentProjectsApi.suggestCode({ unitCode: unitObj?.code || '' });
      if (res?.data?.code) setForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = emptyForm();
    if (typeTab && !isDisbursementTab) next.projectType = typeTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode('');
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    setForm({
      code: row.code || '',
      titleVi: row.titleVi || '',
      titleEn: row.titleEn || '',
      field: row.field || '',
      projectType: row.projectType || 'de_tai_nckh',
      status: row.status || 'dang_thuc_hien',
      academicYear: row.academicYear || '2026-2027',
      unitId: row.unitId?._id || row.unitId || '',
      members: row.members || [],
      supervisors: row.supervisors || [],
      councilEvaluation: row.councilEvaluation || {},
      awards: {
        schoolAward: row.awards?.schoolAward || '',
        ministryAward: row.awards?.ministryAward || '',
        eurekaAward: row.awards?.eurekaAward || '',
        otherAward: row.awards?.otherAward || '',
      },
      outputsText: row.outputsText || '',
      budget: row.budget ? String(row.budget) : '',
      summary: row.summary || '',
      keywords: row.keywords || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form.titleVi.trim()) {
      toast.warning('Vui lòng nhập Tên đề tài NCKH Sinh viên trước khi lưu.');
      return;
    }
    const leaderCount = (form.members || []).filter((m) => m.role === 'chu_nhiem').length;
    if (leaderCount !== 1) {
      toast.warning(
        `Nhóm sinh viên bắt buộc có đúng 01 SV Chủ nhiệm (hiện đang chọn ${leaderCount} SV Chủ nhiệm).`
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
        ? await studentProjectsApi.update(editingItem._id, {
            ...payload,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await studentProjectsApi.create(payload);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M05', res.data._id, pendingFiles);
      }
      setPendingFiles([]);

      if (String(res?.message || '').includes('Cảnh báo UC11')) {
        toast.warning(res.message);
      } else {
        toast.success(res.message);
      }

      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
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
      await studentProjectsApi.softDelete(deletingItem._id);
      toast.warning(`Đã đánh dấu xóa mềm đề tài SV ${deletingItem.code}.`);
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await studentProjectsApi.restore(row._id);
      toast.success('Đã khôi phục đề tài sinh viên.');
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const rows = listQuery.data?.data || [];
  const showBudgetCol = rows.length === 0 || rows.some((r) => r.budget !== null);

  const columns = [
    {
      key: 'code',
      header: 'Mã đề tài SV',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'titleVi',
      header: 'Tên đề tài NCKH Sinh viên',
      render: (r) => {
        const leader = (r.members || []).find((m) => m.role === 'chu_nhiem');
        const gvhd = (r.supervisors || [])
          .map((s) => formatPersonWithDegree(s.academicDegree, s.fullName))
          .join(', ');
        return (
          <div className="max-w-md">
            <p className="font-semibold text-heading line-clamp-2">{r.titleVi}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              SV Chủ nhiệm: <strong className="text-foreground">{leader?.fullName || '—'}</strong>
              {gvhd ? ` · GVHD: ${gvhd}` : ''}
            </p>
            <QuickMediaStrip
              mediaSummary={r.mediaSummary}
              onOpenAllEvidence={() => openStudentProjectDetail(r, 'evidence')}
            />
          </div>
        );
      },
    },
    {
      key: 'unit',
      header: 'Khoa / Năm học',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-heading">{r.unitId?.name || '—'}</p>
          <p className="text-muted-foreground">{r.academicYear}</p>
        </div>
      ),
    },
    ...(showBudgetCol
      ? [
          {
            key: 'budgetProgress',
            header: 'Đã chi trả / Kinh phí HT',
            align: 'right',
            render: (r) => <ProjectPaymentProgressCell row={r} />,
          },
        ]
      : []),
    {
      key: 'awards',
      header: 'Giải thưởng',
      render: (r) => {
        const badges = [];
        if (
          r.awards?.schoolAward &&
          !['khong_dat', 'khong_tham_du'].includes(r.awards.schoolAward)
        ) {
          badges.push(`Trường: ${AWARD_TEXT[r.awards.schoolAward]}`);
        }
        if (
          r.awards?.ministryAward &&
          !['khong_dat', 'khong_tham_du'].includes(r.awards.ministryAward)
        ) {
          badges.push(`Bộ: ${AWARD_TEXT[r.awards.ministryAward]}`);
        }
        if (
          r.awards?.eurekaAward &&
          !['khong_dat', 'khong_tham_du'].includes(r.awards.eurekaAward)
        ) {
          badges.push(`Eureka: ${AWARD_TEXT[r.awards.eurekaAward]}`);
        }
        return badges.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {badges.map((b) => (
              <Badge key={b} variant="warning">
                <Trophy className="w-3 h-3" />
                <span>{b}</span>
              </Badge>
            ))}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        );
      },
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
                  onClick={() => openStudentProjectDetail(r, 'disbursement')}
                  title="Duyệt chi phí & Giải ngân theo đợt"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                >
                  <Wallet className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(r)}
                  title="Chỉnh sửa đề tài SV"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingItem(r)}
                  title="Xóa mềm đề tài SV"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )
          ) : r.budget !== null ? (
            <button
              type="button"
              onClick={() => openStudentProjectDetail(r, 'disbursement')}
              title={
                isStudent
                  ? 'Gửi đề nghị hỗ trợ / Xác nhận đã nhận tiền'
                  : 'Xem tiến độ giải ngân đề tài SV'
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:bg-accent-soft hover:border-primary/40 text-xs font-semibold text-primary transition-colors cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{isStudent || isLecturer ? 'Giải ngân' : 'Chi phí'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openStudentProjectDetail(r, 'info')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border bg-surface-subtle hover:bg-muted text-xs font-semibold text-muted-foreground hover:text-heading transition-colors cursor-pointer"
            >
              <span>Chi tiết</span>
            </button>
          )}
        </div>
      ),
    },
  ];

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

  return (
    <div className="space-y-3 sm:space-y-4">
      <ResearchProjectHubBar
        activeModule="M05"
        currentTotal={listQuery.data?.meta?.total ?? null}
      />

      <PageHeader
        code="M05 · F02"
        title={
          isStudent
            ? 'Đề tài NCKH & Khởi nghiệp của Sinh viên'
            : isLecturer
              ? `Hướng dẫn Đề tài NCKH Sinh viên – ${user?.unit?.name || 'Khoa'}`
              : isFacultyLeader
                ? `Đề tài NCKH Sinh viên – ${user?.unit?.name || 'Cấp Khoa'}`
                : 'Quản lý Đề tài NCKH & Khởi nghiệp Sinh viên'
        }
        description={
          isStudent
            ? 'Không gian dành cho nhóm Sinh viên thực hiện đề tài NCKH & dự án khởi nghiệp (có GVHD đồng hành), nộp báo cáo và xác nhận kinh phí hỗ trợ 2 phía.'
            : isLecturer
              ? 'Theo dõi đề tài NCKH và dự án khởi nghiệp của các nhóm Sinh viên do giảng viên hướng dẫn trong Khoa.'
              : 'Quản lý chuyên biệt hồ sơ NCKH & khởi nghiệp của Sinh viên (khác với M04 – Đề tài NCKH Giảng viên): nhóm SV thực hiện, GVHD, giải thưởng SV NCKH các cấp và kinh phí hỗ trợ.'
        }
        actions={
          <>
            <ExcelActionBar
              reportScope="M05"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        studentProjectsApi.buildExportUrl({
                          keyword: debouncedKw,
                          status: statusFilter,
                          unitId: unitFilter,
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {(isStudent || isLecturer || isFacultyLeader) && (
              <Button leftIcon={Send} onClick={() => setProposalModalOpen(true)}>
                Đăng ký đề xuất NCKH SV
              </Button>
            )}
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm đề tài SV
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5 shrink-0">
        <div role="tablist" aria-label="Phân loại NCKH Sinh viên" className="vhb-chip-scroll">
          {[
            { value: '', label: 'Tất cả hồ sơ SV', icon: GraduationCap },
            { value: 'de_tai_nckh', label: 'Đề tài NCKH Sinh viên' },
            { value: 'khoi_nghiep', label: 'Dự án Khởi nghiệp' },
            { value: 'khac', label: 'Hoạt động khác' },
            { value: 'disbursements', label: 'Đơn duyệt chi & Giải ngân SV', icon: Wallet },
          ].map((t) => {
            const TabIcon = t.icon;
            const active = typeTab === t.value;
            return (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setTypeTab(t.value);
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
            <span>Hiển thị hồ sơ đã xóa mềm</span>
          </label>
        )}
      </div>

      {isDisbursementTab ? (
        <DisbursementRequestsTabView
          refModule="M05"
          unitOptions={unitOptions}
          onOpenProjectById={(pid) => openStudentProjectDetail(pid, 'disbursement')}
        />
      ) : (
        <>
          <SearchFilterBar
            keyword={keyword}
            onKeywordChange={(v) => {
              setKeyword(v);
              setPage(1);
            }}
            searchPlaceholder="Tìm theo mã, tên đề tài hoặc tên sinh viên chủ nhiệm (hỗ trợ gõ không dấu)..."
            hasActiveFilters={Boolean(
              unitFilter ||
                statusFilter ||
                proposalStageFilter ||
                paymentStatusFilter ||
                viewScope === 'mine'
            )}
            sortValue={sortBy}
            onSortChange={(v) => {
              setSortBy(v);
              setPage(1);
            }}
            sortOptions={PROJECT_SORT_OPTIONS}
            onReset={() => {
              setKeyword('');
              setUnitFilter('');
              setStatusFilter('');
              setProposalStageFilter('');
              setPaymentStatusFilter('');
              setViewScope('faculty');
              setSortBy('updated_desc');
              setPage(1);
            }}
            filters={[
              ...(isStudent || isLecturer
                ? [
                    {
                      key: 'viewScope',
                      label: 'Phạm vi trong Khoa',
                      placeholder: 'Tất cả đề tài SV trong Khoa',
                      value: viewScope === 'mine' ? 'mine' : '',
                      onChange: (v) => {
                        setViewScope(v || 'faculty');
                        setPage(1);
                      },
                      options: [
                        {
                          value: 'mine',
                          label: isStudent ? 'Đề tài nhóm tôi tham gia' : 'Đề tài SV tôi hướng dẫn',
                        },
                      ],
                    },
                  ]
                : []),
              {
                key: 'status',
                label: 'Trạng thái hồ sơ',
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
                      label: 'Khoa / Viện',
                      placeholder: 'Tất cả Khoa / Viện',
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
            loading={listQuery.isLoading}
            fetching={listQuery.isFetching}
            onRowClick={(row) => openStudentProjectDetail(row, 'info')}
            onResetFilters={() => {
              setKeyword('');
              setUnitFilter('');
              setStatusFilter('');
              setPaymentStatusFilter('');
              setSortBy('updated_desc');
              setPage(1);
            }}
            pagination={{
              page: listQuery.data?.meta?.page || page,
              limit: listQuery.data?.meta?.limit || limit,
              total: listQuery.data?.meta?.total || 0,
              onPageChange: setPage,
              onLimitChange: (l) => {
                setLimit(l);
                setPage(1);
              },
            }}
          />
        </>
      )}

      {/* Modal Form F02 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingItem
            ? `Cập nhật đề tài SV: ${editingItem.code}`
            : 'Thêm mới Đề tài NCKH Sinh viên (Form F02)'
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu đề tài SV (F02)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Mã đề tài SV"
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
              label="Khoa / Viện quản lý"
              placeholder="-- Chọn Khoa --"
              value={form.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setForm((p) => ({ ...p, unitId: uId }));
                if (!editingItem) suggestCode(uId);
              }}
              options={unitOptions}
            />
            <Input
              label="Năm học"
              required
              value={form.academicYear}
              onChange={(e) => setForm((p) => ({ ...p, academicYear: e.target.value }))}
            />
            <Select
              label="Trạng thái"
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
              error={fieldErrors.titleVi}
              onChange={(e) => setForm((p) => ({ ...p, titleVi: e.target.value }))}
            />
            <Input
              label="Tên tiếng Anh"
              value={form.titleEn}
              onChange={(e) => setForm((p) => ({ ...p, titleEn: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Loại hình"
              value={form.projectType}
              onChange={(e) => setForm((p) => ({ ...p, projectType: e.target.value }))}
              options={[
                { value: 'de_tai_nckh', label: 'Đề tài NCKH Sinh viên' },
                { value: 'khoi_nghiep', label: 'Dự án Khởi nghiệp' },
                { value: 'khac', label: 'Khác' },
              ]}
            />
            <Select
              label="Lĩnh vực nghiên cứu"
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
            <CurrencyInput
              label="Kinh phí hỗ trợ"
              value={form.budget}
              onValueChange={(val) => setForm((p) => ({ ...p, budget: val }))}
              error={fieldErrors.budget}
            />
          </div>

          <PersonSnapshotPicker
            label="Nhóm Sinh viên thực hiện (Đúng 01 Chủ nhiệm)"
            items={form.members}
            onChange={(members) => setForm((p) => ({ ...p, members }))}
            personTypeFilter="student"
            studentMode
            roleOptions={[
              { value: 'chu_nhiem', label: 'SV Chủ nhiệm' },
              { value: 'thanh_vien', label: 'SV Thành viên' },
            ]}
            defaultRole="thanh_vien"
            error={fieldErrors.members}
          />

          <PersonSnapshotPicker
            label="Giảng viên hướng dẫn (Tối đa 02 GVHD)"
            items={form.supervisors}
            onChange={(supervisors) => setForm((p) => ({ ...p, supervisors }))}
            personTypeFilter="lecturer"
            maxItems={2}
            roleOptions={[
              { value: 'gvhd_1', label: 'GVHD 1 (Chính)' },
              { value: 'gvhd_2', label: 'GVHD 2 (Đồng HD)' },
            ]}
            defaultRole="gvhd_1"
            error={fieldErrors.supervisors}
          />

          <div className="p-4 rounded-xl bg-amber-50/50 border border-amber-200/80 dark:bg-amber-500/12 dark:border-amber-500/35 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200">
              Giải thưởng các cấp (Form F02)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <Select
                label="Giải cấp Trường"
                value={form.awards.schoolAward}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    awards: { ...p.awards, schoolAward: e.target.value },
                  }))
                }
                options={SCHOOL_AWARDS}
              />
              <Select
                label="Giải cấp Bộ"
                value={form.awards.ministryAward}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    awards: { ...p.awards, ministryAward: e.target.value },
                  }))
                }
                options={EXTERNAL_AWARDS}
              />
              <Select
                label="Giải thưởng Eureka"
                value={form.awards.eurekaAward}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    awards: { ...p.awards, eurekaAward: e.target.value },
                  }))
                }
                options={EXTERNAL_AWARDS}
              />
              <Input
                label="Giải thưởng khác"
                placeholder="Nhập tên giải..."
                value={form.awards.otherAward}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    awards: { ...p.awards, otherAward: e.target.value },
                  }))
                }
              />
            </div>
          </div>

          <CouncilEvaluationSection
            category="project"
            value={form.councilEvaluation}
            onChange={(councilEvaluation) => setForm((p) => ({ ...p, councilEvaluation }))}
            recordMembers={[...(form.members || []), ...(form.supervisors || [])]}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Textarea
              label="Sản phẩm đạt được"
              rows={2}
              value={form.outputsText}
              onChange={(e) => setForm((p) => ({ ...p, outputsText: e.target.value }))}
            />
            <Textarea
              label="Tóm tắt & Từ khóa"
              rows={2}
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
            />
          </div>

          <FormEvidenceSection
            refModule="M05"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Báo cáo tổng kết SV, Bằng khen & Minh chứng giải thưởng (UC08)"
          />
        </form>
      </Modal>

      {/* DRAWER XEM ĐẦY ĐỦ 100% THÔNG TIN ĐỀ TÀI NCKH SINH VIÊN + GIẢI NGÂN 2 PHÍA + MINH CHỨNG */}
      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        size="xl"
        title={detailItem ? `${detailItem.code} – Chi tiết Đề tài NCKH Sinh viên` : 'Chi tiết'}
        subtitle={
          detailItem
            ? `${TYPE_LABELS[detailItem.projectType] || 'Đề tài NCKH Sinh viên'} · Năm học ${detailItem.academicYear || '—'}`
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
                  : 'Duyệt chi phí & Giải ngân SV'}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-2">
              {detailItem && !detailItem.deletedAt && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={Award}
                  onClick={() => {
                    setCertInitialType('certificate');
                    setCertRecord(detailItem);
                  }}
                >
                  Giấy chứng nhận (QR)
                </Button>
              )}
              {canWrite && detailItem && !detailItem.deletedAt && (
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
                  Chỉnh sửa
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
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={detailItem.status} />
                <Badge variant="indigo">
                  {TYPE_LABELS[detailItem.projectType] || detailItem.projectType}
                </Badge>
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
                refModule="M05"
                project={detailItem}
                onProjectSynced={() => refreshDetailItem(detailItem._id)}
              />
            ) : drawerTab === 'evidence' ? (
              <div className="space-y-2.5">
                <h4 className="font-bold text-heading uppercase">
                  Tệp minh chứng &amp; Liên kết lưu trữ đám mây (UC08)
                </h4>
                <EvidenceManager
                  refModule="M05"
                  refId={detailItem._id}
                  canEdit={canEditDetailEvidence}
                />
              </div>
            ) : (
              <div className="space-y-5">
                <QuickMediaStrip
                  variant="showcase"
                  mediaSummary={detailItem.mediaSummary}
                  onOpenAllEvidence={() => setDrawerTab('evidence')}
                />

                <ProposalWorkflowPanel
                  record={detailItem}
                  refModule="M05"
                  onFacultyReview={async (id, payload) => {
                    try {
                      const res = await studentProjectsApi.facultyReview(id, payload);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      await refreshDetailItem(id);
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  onOfficeApprove={async (id, payload) => {
                    try {
                      const res = await studentProjectsApi.officeApprove(id, payload);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      await refreshDetailItem(id);
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  onToggleLock={async (id) => {
                    try {
                      const res = await studentProjectsApi.toggleLock(id);
                      toast.success(res.message);
                      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
                      queryClient.invalidateQueries({ queryKey: ['projects'] });
                      await refreshDetailItem(id);
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                />

                {detailItem.budget !== null && (
                  <div className="p-3.5 rounded-2xl border border-border bg-surface-subtle space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold uppercase tracking-wider text-primary text-[11px] inline-flex items-center gap-1.5">
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Kinh phí Hỗ trợ &amp; Đã chi trả</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setDrawerTab('disbursement')}
                        className="text-xs font-bold text-primary hover:underline cursor-pointer"
                      >
                        Mở Duyệt chi &amp; Xác nhận nhận tiền 2 phía →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-card border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Kinh phí hỗ trợ</p>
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

                <div className="p-4 rounded-2xl border border-border bg-card grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <p className="text-muted-foreground">Mã đề tài SV</p>
                    <p className="font-mono font-bold text-primary mt-0.5">{detailItem.code}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Khoa / Viện quản lý</p>
                    <p className="font-semibold text-heading mt-0.5">
                      {detailItem.unitId?.name || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Lĩnh vực nghiên cứu</p>
                    <p className="font-semibold text-heading mt-0.5">{detailItem.field || '—'}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Năm học thực hiện</p>
                    <p className="font-semibold text-heading mt-0.5">
                      {detailItem.academicYear || '—'}
                    </p>
                  </div>
                </div>

                {/* Nhóm Sinh viên thực hiện */}
                <div className="space-y-2">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    <span>Nhóm Sinh viên thực hiện ({(detailItem.members || []).length} SV)</span>
                  </h4>
                  <ul className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
                    {(detailItem.members || []).map((m, i) => (
                      <li
                        key={i}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-heading">
                            {m.fullName}
                            {m.code && (
                              <span className="ml-1.5 font-mono text-[11px] text-primary">
                                ({m.code})
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {[
                              m.studentClass ? `Lớp ${m.studentClass}` : '',
                              m.cohort ? `Khóa ${m.cohort}` : '',
                              m.email,
                              m.phone,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Sinh viên nghiên cứu'}
                          </p>
                        </div>
                        <Badge variant={m.role === 'chu_nhiem' ? 'indigo' : 'neutral'}>
                          {m.role === 'chu_nhiem' ? 'SV Chủ nhiệm' : 'SV Thành viên'}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Giảng viên hướng dẫn */}
                <div className="space-y-2">
                  <h4 className="font-bold text-heading uppercase">
                    Giảng viên hướng dẫn ({(detailItem.supervisors || []).length} GVHD)
                  </h4>
                  {(detailItem.supervisors || []).length === 0 ? (
                    <p className="text-muted-foreground">Chưa cập nhật giảng viên hướng dẫn.</p>
                  ) : (
                    <ul className="divide-y divide-border rounded-2xl border border-border bg-card overflow-hidden">
                      {detailItem.supervisors.map((s, idx) => (
                        <li
                          key={idx}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-heading">
                              {formatPersonWithDegree(s.academicDegree, s.fullName)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {[s.unitName, s.email, s.phone].filter(Boolean).join(' · ') ||
                                'Giảng viên hướng dẫn khoa học'}
                            </p>
                          </div>
                          <Badge variant="indigo">
                            {s.role === 'gvhd_2' ? 'GVHD 2 (Đồng HD)' : 'GVHD 1 (Chính)'}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Giải thưởng các cấp & Sản phẩm đạt được */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-3">
                  <h4 className="font-bold text-heading uppercase inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    <span>Giải thưởng NCKH Sinh viên &amp; Sản phẩm đạt được</span>
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-surface-subtle border border-border/70">
                      <p className="text-[10.5px] text-muted-foreground">Giải Cấp Trường</p>
                      <p className="font-bold text-heading mt-0.5">
                        {AWARD_TEXT[detailItem.awards?.schoolAward] || 'Chưa xét / Không có'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-subtle border border-border/70">
                      <p className="text-[10.5px] text-muted-foreground">Giải Cấp Bộ</p>
                      <p className="font-bold text-heading mt-0.5">
                        {AWARD_TEXT[detailItem.awards?.ministryAward] || 'Chưa xét / Không có'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-subtle border border-border/70">
                      <p className="text-[10.5px] text-muted-foreground">Giải thưởng Euréka</p>
                      <p className="font-bold text-heading mt-0.5">
                        {AWARD_TEXT[detailItem.awards?.eurekaAward] || 'Chưa xét / Không có'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-surface-subtle border border-border/70">
                      <p className="text-[10.5px] text-muted-foreground">Giải thưởng khác</p>
                      <p className="font-bold text-heading mt-0.5">
                        {detailItem.awards?.otherAward || '—'}
                      </p>
                    </div>
                  </div>
                  {detailItem.outputsText && (
                    <p className="text-foreground">
                      <strong className="text-heading">Sản phẩm đạt được:</strong>{' '}
                      {detailItem.outputsText}
                    </p>
                  )}
                </div>

                {/* Hội đồng đánh giá & Nghiệm thu (UC11) */}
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
                        Xuất Giấy chứng nhận NCKH SV (PDF / QR)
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
                </div>

                {/* Tóm tắt & Dấu vết thời gian */}
                <div className="p-4 rounded-2xl border border-border bg-card space-y-2.5">
                  <h4 className="font-bold text-heading uppercase">Tóm tắt &amp; Từ khóa</h4>
                  <p className="text-foreground leading-relaxed whitespace-pre-line">
                    {detailItem.summary || 'Chưa cập nhật tóm tắt đề tài.'}
                  </p>
                  <div className="pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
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
        refModule="M05"
        fieldOptions={fieldOptions}
        onSubmitProposal={async (payload) => {
          const res = await studentProjectsApi.propose(payload);
          queryClient.invalidateQueries({ queryKey: ['student-projects'] });
          queryClient.invalidateQueries({ queryKey: ['projects'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
          return res;
        }}
      />

      <CertificateAndDecisionModal
        open={Boolean(certRecord)}
        onClose={() => setCertRecord(null)}
        record={certRecord}
        refModule="M05"
        initialDocType={certInitialType}
      />

      <ExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Nhập danh sách Đề tài NCKH Sinh viên từ Excel (UC09)"
        templateEndpoint="/student-projects/excel/template"
        previewEndpoint="/student-projects/excel/preview"
        importEndpoint="/student-projects/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['student-projects'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm đề tài NCKH Sinh viên"
        description={`Đánh dấu xóa đề tài "${deletingItem?.titleVi}" (${deletingItem?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
