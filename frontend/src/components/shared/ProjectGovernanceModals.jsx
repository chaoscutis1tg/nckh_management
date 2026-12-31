import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileDown,
  FileSignature,
  Film,
  Handshake,
  History,
  Layers,
  Lock,
  Printer,
  QrCode,
  RotateCcw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { CurrencyInput } from '../ui/CurrencyInput.jsx';
import { Input } from '../ui/Input.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Select } from '../ui/Select.jsx';
import { Textarea } from '../ui/Textarea.jsx';
import { FormEvidenceSection } from './FormEvidenceSection.jsx';
import { LegalComplianceModal } from './LegalComplianceModal.jsx';
import { OfficialMeritCertificateView } from './OfficialMeritCertificateView.jsx';
import { PersonSnapshotPicker } from './PersonSnapshotPicker.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { buildOfficialCertificateMeta } from '../../lib/certificateSerial.js';
import { uploadPendingEvidenceFiles } from '../../lib/evidenceUpload.js';
import {
  formatCurrencyVND,
  formatDateTimeVN,
  formatPersonWithDegree,
} from '../../lib/formatters.js';
import httpClient from '../../lib/httpClient.js';
import { buildPrintableMeritCertificateHtml } from '../../lib/meritCertificatePrint.js';
import {
  clearProposalDraft,
  formatRemainingDurationVN,
  hasMeaningfulDraftContent,
  loadProposalDraft,
  saveProposalDraft,
} from '../../lib/proposalDraftStorage.js';
import { buildQrSvgMarkup } from '../../lib/qrSvg.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { toast } from '../../stores/toast.store.js';

const STAGE_META = {
  none: { label: 'Hồ sơ quản lý chính thức', variant: 'neutral' },
  faculty_review: { label: 'Bước 1/3 · Chờ Trưởng khoa sơ duyệt', variant: 'warning' },
  office_review: { label: 'Bước 2/3 · Đã qua Khoa – Chờ Phòng QLKH&XB duyệt', variant: 'indigo' },
  approved: { label: 'Bước 3/3 · Đã phê duyệt & giao thực hiện', variant: 'success' },
  revision_requested: { label: 'Yêu cầu chỉnh sửa / bổ sung thuyết minh', variant: 'danger' },
};

const COUNCIL_ROLE_TEXT = {
  chu_tich: 'Chủ tịch Hội đồng',
  pho_chu_tich: 'Phó Chủ tịch HĐ',
  phan_bien_1: 'Ủy viên Phản biện 1',
  phan_bien_2: 'Ủy viên Phản biện 2',
  thu_ky: 'Ủy viên Thư ký',
  uy_vien: 'Ủy viên',
};

const AWARD_TEXT = {
  nhat: 'Giải Nhất',
  nhi: 'Giải Nhì',
  ba: 'Giải Ba',
  khuyen_khich: 'Giải Khuyến khích',
};

/**
 * 1. Khung hiển thị & Thao tác Phê duyệt Đề xuất Trực tuyến 3 cấp + Trạng thái Khóa Quyết toán (Admin Unlock).
 */
export function ProposalWorkflowPanel({
  record,
  refModule = 'M04',
  onFacultyReview,
  onOfficeApprove,
  onToggleLock,
}) {
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const isStaff = useAuthStore((s) => s.isStaff());
  const isFacultyLeader = useAuthStore((s) => s.isFacultyLeader());

  const wf = record?.proposalWorkflow || { stage: 'none' };
  const stage = wf.stage || 'none';
  const isProposalFlow =
    stage !== 'none' || record?.status === 'de_xuat' || record?.status === 'thuyet_minh';

  const sameFaculty =
    isAdmin ||
    (user?.unit?._id &&
      String(record?.unitId?._id || record?.unitId || '') === String(user.unit._id));

  const canDoFacultyReview =
    (isFacultyLeader || isAdmin) &&
    sameFaculty &&
    (stage === 'faculty_review' || (stage === 'none' && record?.status === 'de_xuat'));

  const canDoOfficeApprove =
    (isStaff || isAdmin) &&
    (stage === 'office_review' ||
      stage === 'faculty_review' ||
      record?.status === 'thuyet_minh' ||
      record?.status === 'de_xuat');

  const [comment, setComment] = useState('');
  const [approvedBudget, setApprovedBudget] = useState('');
  const [decisionNo, setDecisionNo] = useState('');
  const [contractNo, setContractNo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const defaultBudget =
      wf.proposedBudget > 0 ? wf.proposedBudget : Number(record?.schoolBudget || record?.budget || 0);
    setApprovedBudget(defaultBudget > 0 ? String(defaultBudget) : '');
    setDecisionNo(wf.officialDecisionNo || record?.assignmentDecisionNo || '');
    setContractNo(record?.contractNumber || '');
    setComment('');
  }, [record?._id, wf.proposedBudget, wf.officialDecisionNo, record?.budget, record?.schoolBudget, record?.assignmentDecisionNo, record?.contractNumber]);

  const handleFacultyAction = async (decision) => {
    if (decision === 'revision_requested' && comment.trim().length < 4) {
      toast.warning('Vui lòng nhập ý kiến góp ý / nội dung cần chỉnh sửa cho nhóm đề xuất.');
      return;
    }
    setBusy(true);
    try {
      await onFacultyReview?.(record._id, { decision, comment: comment.trim() });
      setComment('');
    } finally {
      setBusy(false);
    }
  };

  const handleOfficeAction = async (decision) => {
    if (decision === 'revision_requested' && comment.trim().length < 4) {
      toast.warning('Vui lòng nhập lý do yêu cầu bổ sung / điều chỉnh.');
      return;
    }
    setBusy(true);
    try {
      await onOfficeApprove?.(record._id, {
        decision,
        approvedBudget: Number(approvedBudget || 0),
        officialDecisionNo: decisionNo.trim(),
        ...(refModule === 'M04' ? { contractNumber: contractNo.trim() } : {}),
        comment: comment.trim(),
      });
      setComment('');
    } finally {
      setBusy(false);
    }
  };

  const handleLockClick = async () => {
    setBusy(true);
    try {
      await onToggleLock?.(record._id);
    } finally {
      setBusy(false);
    }
  };

  const isEligibleForSettlementLock =
    record?.status === 'da_nghiem_thu' &&
    Boolean(
      record?.councilEvaluation?.decisionNumber ||
        record?.councilEvaluation?.gradeCode ||
        record?.councilEvaluation?.averageScore !== null
    ) &&
    (Number(record?.budget || 0) === 0 || record?.paymentStatus === 'da_chi_du');

  if (!isProposalFlow && !isEligibleForSettlementLock) {
    return null;
  }

  const stMeta = STAGE_META[stage] || STAGE_META.none;

  return (
    <div className="space-y-3">
      {/* Khung Khóa bảo toàn hồ sơ đã nghiệm thu & tất toán 100% kinh phí */}
      {isEligibleForSettlementLock && (
        <div
          className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
            record?.isSettlementLocked
              ? 'bg-emerald-50/70 border-emerald-200 dark:bg-emerald-500/12 dark:border-emerald-400/30'
              : 'bg-amber-50/70 border-amber-200 dark:bg-amber-500/12 dark:border-amber-400/30'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {record?.isSettlementLocked ? (
              <Lock className="w-4 h-4 text-emerald-700 dark:text-emerald-300 mt-0.5 shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
            )}
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-heading">
                {record?.isSettlementLocked
                  ? 'Hồ sơ đã khóa bảo toàn sau Quyết định nghiệm thu & Tất toán 100% kinh phí'
                  : 'Hồ sơ đang được Quản trị viên mở khóa tạm thời để điều chỉnh'}
              </p>
              <p className="text-muted-foreground">
                {record?.isSettlementLocked
                  ? 'Danh sách thành viên thực hiện và kinh phí duyệt đã được khóa chống sửa đổi. Chỉ Quản trị viên mới có quyền mở khóa.'
                  : 'Sau khi hoàn tất điều chỉnh ngoại lệ, Quản trị viên nên khóa lại để bảo vệ toàn vẹn lịch sử quyết toán.'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <Button
              size="sm"
              variant={record?.isSettlementLocked ? 'outline' : 'primary'}
              leftIcon={record?.isSettlementLocked ? Unlock : Lock}
              loading={busy}
              onClick={handleLockClick}
            >
              {record?.isSettlementLocked ? 'Mở khóa (Admin)' : 'Khóa lại hồ sơ'}
            </Button>
          )}
        </div>
      )}

      {/* Khung Quy trình Đăng ký & Xét duyệt Đề xuất Trực tuyến 3 Cấp */}
      {isProposalFlow && (
        <div className="p-4 rounded-2xl border border-primary/25 bg-accent-soft/55 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                Luồng Đăng ký &amp; Phê duyệt Đề tài 3 Cấp
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {wf.isLateSubmission && (
                <Badge variant="warning">Nộp bổ sung sau hạn</Badge>
              )}
              <Badge variant={stMeta.variant}>{stMeta.label}</Badge>
            </div>
          </div>

          {/* Tiến trình 3 bước trực quan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-card border border-border">
              <p className="font-bold text-heading">1. Đề xuất trực tuyến</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {wf.submittedByName
                  ? `${wf.submittedByName} · ${formatDateTimeVN(wf.submittedAt)}`
                  : 'Đã tiếp nhận hồ sơ đề xuất'}
              </p>
              {wf.proposedBudget > 0 && (
                <p className="text-[11px] font-semibold text-primary mt-0.5 tabular-nums">
                  KP đề xuất: {formatCurrencyVND(wf.proposedBudget)}
                </p>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-card border border-border">
              <p className="font-bold text-heading">2. Trưởng khoa sơ duyệt</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {wf.facultyReviewedAt
                  ? `${wf.facultyReviewerName} (${wf.facultyDecision === 'approved' ? 'Thông qua' : 'Yêu cầu sửa'})`
                  : 'Đang chờ Hội đồng Khoa sơ duyệt'}
              </p>
              {wf.facultyComment && (
                <p className="text-[11px] italic text-foreground mt-0.5 line-clamp-2">
                  “{wf.facultyComment}”
                </p>
              )}
            </div>

            <div className="p-2.5 rounded-xl bg-card border border-border">
              <p className="font-bold text-heading">3. Phòng QLKH&amp;XB duyệt</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {wf.officeReviewedAt
                  ? `${wf.officeReviewerName} (${wf.officeDecision === 'approved' ? 'Đã phê duyệt' : 'Yêu cầu bổ sung'})`
                  : 'Chờ phê duyệt cấp Trường & cấp KP'}
              </p>
              {wf.officialDecisionNo && (
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  QĐ: {wf.officialDecisionNo}
                </p>
              )}
            </div>
          </div>

          {/* Hành động Sơ duyệt dành cho Trưởng khoa */}
          {canDoFacultyReview && (
            <div className="p-3 rounded-xl bg-card border border-border space-y-2.5">
              <p className="text-xs font-bold text-heading">
                Thao tác Sơ duyệt cấp Khoa (Dành cho Trưởng khoa / Lãnh đạo Khoa)
              </p>
              <Textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Nhập nhận xét chuyên môn của Khoa hoặc nội dung yêu cầu chỉnh sửa thuyết minh..."
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={XCircle}
                  loading={busy}
                  onClick={() => handleFacultyAction('revision_requested')}
                >
                  Yêu cầu chỉnh sửa
                </Button>
                <Button
                  size="sm"
                  leftIcon={CheckCircle2}
                  loading={busy}
                  onClick={() => handleFacultyAction('approved')}
                >
                  Thông qua sơ duyệt Khoa → Chuyển QLKH&amp;XB
                </Button>
              </div>
            </div>
          )}

          {/* Hành động Phê duyệt chính thức & Cấp kinh phí dành cho Phòng QLKH&XB */}
          {canDoOfficeApprove && (
            <div className="p-3 rounded-xl bg-card border border-border space-y-3">
              <p className="text-xs font-bold text-heading">
                Phê duyệt chính thức &amp; Giao kinh phí thực hiện (Phòng QLKH&amp;XB)
              </p>
              <div className={`grid grid-cols-1 ${refModule === 'M04' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                <CurrencyInput
                  label={refModule === 'M04' ? 'Ngân sách Trường cấp (VNĐ)' : 'Kinh phí hỗ trợ duyệt (VNĐ)'}
                  value={approvedBudget}
                  onValueChange={setApprovedBudget}
                />
                <Input
                  label="Số Quyết định giao đề tài"
                  placeholder="VD: 215/QĐ-VHB-QLKH"
                  value={decisionNo}
                  onChange={(e) => setDecisionNo(e.target.value)}
                />
                {refModule === 'M04' && (
                  <Input
                    label="Số Hợp đồng NCKH ký kết"
                    placeholder="VD: 48/2026/HĐ-KHCN-VHB"
                    value={contractNo}
                    onChange={(e) => setContractNo(e.target.value)}
                  />
                )}
              </div>
              <Textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Ghi chú phê duyệt hoặc nội dung yêu cầu hoàn thiện dự toán..."
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={XCircle}
                  loading={busy}
                  onClick={() => handleOfficeAction('revision_requested')}
                >
                  Trả hồ sơ bổ sung
                </Button>
                <Button
                  size="sm"
                  leftIcon={CheckCircle2}
                  loading={busy}
                  onClick={() => handleOfficeAction('approved')}
                >
                  Phê duyệt chính thức &amp; Giao thực hiện
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const LECTURER_LEVEL_ADVISOR = {
  'Cấp Khoa': {
    durationMonths: '6',
    defaultBudget: '15000000',
    budgetPresets: [10_000_000, 15_000_000, 20_000_000],
    outputHint: '01 bài báo Kỷ yếu/Tạp chí chuyên ngành + Báo cáo tổng kết cấp Khoa',
    defaultScientific: '01 bài báo đăng Kỷ yếu Hội thảo / Tạp chí khoa học chuyên ngành',
  },
  'Cấp Trường': {
    durationMonths: '12',
    defaultBudget: '35000000',
    budgetPresets: [30_000_000, 45_000_000, 60_000_000],
    outputHint: '01–02 bài báo ISSN tính điểm HĐGSNN + Hướng dẫn 01 nhóm SV NCKH',
    defaultScientific: '01 bài báo đăng Tạp chí khoa học chuyên ngành có ISSN (tính điểm HĐGSNN)',
  },
  'Hợp tác Doanh nghiệp': {
    durationMonths: '18',
    defaultBudget: '55000000',
    budgetPresets: [45_000_000, 65_000_000, 90_000_000],
    outputHint: 'Khuyến nghị kê khai Vốn đối ứng DN + Biên bản chuyển giao sản phẩm ứng dụng',
    defaultScientific: '01 bài báo chuyên ngành + 01 Giải pháp hữu ích / Bản quyền phần mềm',
  },
  'Cấp Bộ/Tỉnh': {
    durationMonths: '18',
    defaultBudget: '120000000',
    budgetPresets: [100_000_000, 140_000_000, 180_000_000],
    outputHint: '01 bài báo Scopus/WoS hoặc 02 bài HĐGSNN + Sản phẩm chuyển giao Sở/Ban/Ngành',
    defaultScientific: '01 bài báo quốc tế Scopus/WoS + 01 bài báo tạp chí chuyên ngành trong nước',
  },
  'Cấp Bộ / Tỉnh': {
    durationMonths: '18',
    defaultBudget: '120000000',
    budgetPresets: [100_000_000, 140_000_000, 180_000_000],
    outputHint: '01 bài báo Scopus/WoS hoặc 02 bài HĐGSNN + Sản phẩm chuyển giao Sở/Ban/Ngành',
    defaultScientific: '01 bài báo quốc tế Scopus/WoS + 01 bài báo tạp chí chuyên ngành trong nước',
  },
  'Cấp Quốc gia': {
    durationMonths: '24',
    defaultBudget: '300000000',
    budgetPresets: [250_000_000, 350_000_000, 500_000_000],
    outputHint: '02 bài báo quốc tế ISI/Scopus + Hỗ trợ đào tạo Sau đại học & Đăng ký SHTT',
    defaultScientific: '02 bài báo quốc tế thuộc danh mục Web of Science / Scopus (Q1–Q3)',
  },
};

const STUDENT_TYPE_ADVISOR = {
  de_tai_nckh: {
    defaultBudget: '10000000',
    budgetPresets: [6_000_000, 8_000_000, 10_000_000, 12_000_000],
    outputHint: 'Báo cáo tổng kết NCKH SV + 01 bài Kỷ yếu Hội nghị SV NCKH / Sản phẩm mẫu',
  },
  khoi_nghiep: {
    defaultBudget: '15000000',
    budgetPresets: [10_000_000, 15_000_000, 20_000_000, 25_000_000],
    outputHint: 'Sản phẩm MVP / Video Pitching Demo + Hồ sơ dự thi SV-STARTUP / Euréka',
  },
  khac: {
    defaultBudget: '5000000',
    budgetPresets: [3_000_000, 5_000_000, 8_000_000],
    outputHint: 'Báo cáo chuyên đề học thuật / Tư liệu truyền thông khoa học sinh viên',
  },
};

/**
 * 2. Hộp thoại Gửi Đề xuất Đề tài Trực tuyến Thông minh & Đa phương tiện (Dành cho Giảng viên tại M04 và Sinh viên / GVHD tại M05).
 */
export function OnlineProposalModal({
  open,
  onClose,
  refModule = 'M04',
  fieldOptions = [],
  levelOptions = [],
  onSubmitProposal,
}) {
  const user = useAuthStore((s) => s.user);
  const isM05 = refModule === 'M05';

  const [activeStep, setActiveStep] = useState('general'); // 'general' | 'team_content' | 'outputs_media' | 'all'
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [subType, setSubType] = useState(isM05 ? 'de_tai_nckh' : 'de_tai');
  const [level, setLevel] = useState('Cấp Trường');
  const [field, setField] = useState('Khoa học kỹ thuật và công nghệ');
  const [researchTypes, setResearchTypes] = useState(['ung_dung']);
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [durationMonths, setDurationMonths] = useState('12');
  const [proposedBudget, setProposedBudget] = useState(isM05 ? '10000000' : '35000000');
  const [counterpartBudget, setCounterpartBudget] = useState('');
  const [counterpartSource, setCounterpartSource] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [urgencyAndOverview, setUrgencyAndOverview] = useState('');
  const [methodology, setMethodology] = useState('');
  const [scientificOut, setScientificOut] = useState('');
  const [trainingOut, setTrainingOut] = useState('');
  const [applicationOut, setApplicationOut] = useState('');
  const [members, setMembers] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [summary, setSummary] = useState('');
  const [keywords, setKeywords] = useState('');
  const [pendingFiles, setPendingFiles] = useState([]);
  const [acceptedLegal, setAcceptedLegal] = useState(true);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [restorableDraft, setRestorableDraft] = useState(null);
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState(null);

  const isStaffOrAdmin = user?.role === 'admin' || user?.role === 'staff';
  const debouncedTitleVi = useDebounce(titleVi, 500);

  const publicCfgQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: () => httpClient.get('/public-config'),
    enabled: open,
    staleTime: 30_000,
  });
  const proposalWindow = publicCfgQuery.data?.data?.proposalWindow || null;
  const isWindowBlockedForUser =
    Boolean(proposalWindow) && !proposalWindow.canSubmit && !isStaffOrAdmin;

  const similarityQuery = useQuery({
    queryKey: ['proposal-similarity', debouncedTitleVi.trim()],
    queryFn: () =>
      httpClient.get('/proposals/check-similarity', {
        params: { title: debouncedTitleVi.trim() },
      }),
    enabled: open && debouncedTitleVi.trim().length >= 8,
    staleTime: 20_000,
  });
  const similarMatches = similarityQuery.data?.data?.matches || [];

  useEffect(() => {
    if (!open) return;
    setActiveStep('general');
    setAcceptedLegal(true);
    setTitleVi('');
    setTitleEn('');
    setSubType(isM05 ? 'de_tai_nckh' : 'de_tai');
    setLevel('Cấp Trường');
    setField(fieldOptions[0]?.value || 'Khoa học kỹ thuật và công nghệ');
    setResearchTypes(['ung_dung']);
    setAcademicYear('2026-2027');
    setDurationMonths('12');
    setProposedBudget(isM05 ? '10000000' : '35000000');
    setCounterpartBudget('');
    setCounterpartSource('');
    setPartnerName('');
    setUrgencyAndOverview('');
    setMethodology('');
    setScientificOut('');
    setTrainingOut('');
    setApplicationOut('');
    setSummary('');
    setKeywords('');
    setPendingFiles([]);
    setLastAutoSavedAt(null);

    // Kiểm tra bản nháp đang viết dở đã lưu tự động trong trình duyệt của tài khoản hiện tại
    const savedDraft = loadProposalDraft(refModule, user?._id);
    setRestorableDraft(savedDraft);

    // Ưu tiên lấy đúng hồ sơ học thuật thật trong M03 (user.person) thay vì nhãn tài khoản hệ thống (VD: "Trưởng Khoa...")
    const linkedPerson = user?.person || null;

    if (isM05) {
      if (user?.role === 'student') {
        setMembers([
          {
            personId: linkedPerson?._id || user.personId || null,
            code: linkedPerson?.code || '',
            fullName: linkedPerson?.fullName || user.fullName,
            role: 'chu_nhiem',
          },
        ]);
        setSupervisors([]);
      } else if (user?.role === 'lecturer' && linkedPerson) {
        setMembers([]);
        setSupervisors([
          {
            personId: linkedPerson._id,
            code: linkedPerson.code || '',
            fullName: linkedPerson.fullName,
            academicDegree: linkedPerson.academicDegree || '',
            unitName: user.unit?.name || '',
            role: 'gvhd_1',
          },
        ]);
      } else {
        // Trưởng khoa / Chuyên viên mở form đăng ký hộ nhóm SV -> để trống ô GVHD để chọn đúng giảng viên trong Khoa
        setMembers([]);
        setSupervisors([]);
      }
    } else if (linkedPerson && linkedPerson.personType !== 'student') {
      setMembers([
        {
          personId: linkedPerson._id,
          code: linkedPerson.code || '',
          fullName: linkedPerson.fullName,
          academicDegree: linkedPerson.academicDegree || '',
          unitName: user?.unit?.name || '',
          role: 'chu_nhiem',
        },
      ]);
    } else if (user?.role === 'lecturer') {
      setMembers([
        {
          personId: user.personId || null,
          fullName: user.fullName,
          unitName: user.unit?.name || '',
          role: 'chu_nhiem',
        },
      ]);
    } else {
      setMembers([]);
    }
  }, [open, isM05, refModule, user, fieldOptions]);

  const toggleProposalResearchType = (val) => {
    setResearchTypes((prev) => {
      const exists = prev.includes(val);
      const next = exists ? prev.filter((r) => r !== val) : [...prev, val];
      return next.length > 0 ? next : ['ung_dung'];
    });
  };

  const advisor = isM05
    ? STUDENT_TYPE_ADVISOR[subType] || STUDENT_TYPE_ADVISOR.de_tai_nckh
    : LECTURER_LEVEL_ADVISOR[level] || LECTURER_LEVEL_ADVISOR['Cấp Trường'];

  const handleSmartLevelChange = (nextLevel) => {
    setLevel(nextLevel);
    const guide = LECTURER_LEVEL_ADVISOR[nextLevel];
    if (guide) {
      setDurationMonths(guide.durationMonths);
      setProposedBudget(guide.defaultBudget);
    }
  };

  const handleSmartStudentTypeChange = (nextType) => {
    setSubType(nextType);
    const guide = STUDENT_TYPE_ADVISOR[nextType];
    if (guide) {
      setProposedBudget(guide.defaultBudget);
    }
  };

  // Tự động lưu nháp sau 600ms ngừng gõ khi người dùng đã nhập nội dung có ý nghĩa (chống mất bài khi tắt nhầm tab / sập nguồn)
  useEffect(() => {
    if (!open) return undefined;
    const draftFields = {
      titleVi,
      titleEn,
      subType,
      level,
      field,
      researchTypes,
      academicYear,
      durationMonths,
      proposedBudget,
      counterpartBudget,
      counterpartSource,
      partnerName,
      urgencyAndOverview,
      methodology,
      scientificOut,
      trainingOut,
      applicationOut,
      members,
      supervisors,
      summary,
      keywords,
      pendingFiles,
    };
    if (!hasMeaningfulDraftContent(draftFields)) return undefined;

    const timer = setTimeout(() => {
      const saved = saveProposalDraft(refModule, user?._id, draftFields);
      if (saved) {
        setLastAutoSavedAt(saved.savedAt);
        setRestorableDraft(null);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [
    open,
    refModule,
    user?._id,
    titleVi,
    titleEn,
    subType,
    level,
    field,
    researchTypes,
    academicYear,
    durationMonths,
    proposedBudget,
    counterpartBudget,
    counterpartSource,
    partnerName,
    urgencyAndOverview,
    methodology,
    scientificOut,
    trainingOut,
    applicationOut,
    members,
    supervisors,
    summary,
    keywords,
    pendingFiles,
  ]);

  const handleRestoreDraft = () => {
    if (!restorableDraft) return;
    setTitleVi(restorableDraft.titleVi || '');
    setTitleEn(restorableDraft.titleEn || '');
    if (restorableDraft.subType) setSubType(restorableDraft.subType);
    if (restorableDraft.level) setLevel(restorableDraft.level);
    if (restorableDraft.field) setField(restorableDraft.field);
    if (Array.isArray(restorableDraft.researchTypes) && restorableDraft.researchTypes.length > 0) {
      setResearchTypes(restorableDraft.researchTypes);
    }
    if (restorableDraft.academicYear) setAcademicYear(restorableDraft.academicYear);
    if (restorableDraft.durationMonths) setDurationMonths(restorableDraft.durationMonths);
    if (restorableDraft.proposedBudget !== undefined) setProposedBudget(restorableDraft.proposedBudget);
    if (restorableDraft.counterpartBudget !== undefined) {
      setCounterpartBudget(restorableDraft.counterpartBudget);
    }
    setCounterpartSource(restorableDraft.counterpartSource || '');
    setPartnerName(restorableDraft.partnerName || '');
    setUrgencyAndOverview(restorableDraft.urgencyAndOverview || '');
    setMethodology(restorableDraft.methodology || '');
    setScientificOut(restorableDraft.scientificOut || '');
    setTrainingOut(restorableDraft.trainingOut || '');
    setApplicationOut(restorableDraft.applicationOut || '');
    if (Array.isArray(restorableDraft.members) && restorableDraft.members.length > 0) {
      setMembers(restorableDraft.members);
    }
    if (Array.isArray(restorableDraft.supervisors) && restorableDraft.supervisors.length > 0) {
      setSupervisors(restorableDraft.supervisors);
    }
    setSummary(restorableDraft.summary || '');
    setKeywords(restorableDraft.keywords || '');
    if (Array.isArray(restorableDraft.savedCloudLinks) && restorableDraft.savedCloudLinks.length > 0) {
      setPendingFiles(restorableDraft.savedCloudLinks);
    }
    setLastAutoSavedAt(restorableDraft.savedAt || new Date().toISOString());
    if (restorableDraft.droppedLocalFileCount > 0) {
      toast.info(
        'Đã khôi phục nội dung thuyết minh & link đám mây. Vui lòng chọn lại tệp đính kèm từ ổ cứng nếu cần.'
      );
    } else {
      toast.success('Đã khôi phục toàn bộ bản nháp thuyết minh đang viết dở.');
    }
    setRestorableDraft(null);
  };

  const handleDiscardDraft = () => {
    clearProposalDraft(refModule, user?._id);
    setRestorableDraft(null);
    setLastAutoSavedAt(null);
    toast.info('Đã xóa bản nháp cũ để bắt đầu viết đề xuất mới.');
  };

  // Tính % độ hoàn thiện hồ sơ đề xuất theo thời gian thực để hướng dẫn thông minh
  const completenessChecks = [
    {
      key: 'title',
      label: 'Tên đề tài',
      done: titleVi.trim().length >= 5,
      step: 'general',
    },
    {
      key: 'budget',
      label: 'Dự toán kinh phí',
      done: Number(proposedBudget || 0) > 0 || Number(counterpartBudget || 0) > 0,
      step: 'general',
    },
    {
      key: 'team',
      label: isM05 ? 'Nhóm SV thực hiện' : 'GV Chủ nhiệm',
      done: members.length > 0,
      step: 'team_content',
    },
    ...(isM05
      ? [
          {
            key: 'gvhd',
            label: 'Giảng viên HD',
            done: supervisors.length > 0,
            step: 'team_content',
          },
        ]
      : []),
    {
      key: 'summary',
      label: 'Mục tiêu & Thuyết minh',
      done: summary.trim().length >= 10,
      step: 'team_content',
    },
    {
      key: 'outputs',
      label: isM05 ? 'Từ khóa nghiên cứu' : 'Sản phẩm Dạng I–III',
      done: isM05
        ? keywords.trim().length >= 3
        : Boolean(scientificOut.trim() || trainingOut.trim() || applicationOut.trim()),
      step: 'outputs_media',
    },
    {
      key: 'media',
      label: 'Đa phương tiện / Tệp đính kèm',
      done: pendingFiles.length > 0,
      step: 'outputs_media',
    },
  ];
  const completedCheckCount = completenessChecks.filter((c) => c.done).length;
  const completenessPct = Math.round((completedCheckCount / completenessChecks.length) * 100);

  const handleSend = async (e) => {
    e?.preventDefault();
    if (isWindowBlockedForUser) {
      toast.error(
        proposalWindow?.message || 'Cổng tiếp nhận đề xuất trực tuyến hiện đang tạm đóng.'
      );
      return;
    }
    if (titleVi.trim().length < 5) {
      setActiveStep((prev) => (prev === 'all' ? 'all' : 'general'));
      toast.warning('Vui lòng nhập tên đề tài đề xuất (tối thiểu 5 ký tự).');
      return;
    }
    if (members.length === 0) {
      setActiveStep((prev) => (prev === 'all' ? 'all' : 'team_content'));
      toast.warning(
        isM05
          ? 'Vui lòng chọn ít nhất 01 Sinh viên Chủ nhiệm thực hiện đề tài.'
          : 'Vui lòng chọn Giảng viên Chủ nhiệm thực hiện đề tài.'
      );
      return;
    }
    if (summary.trim().length < 10) {
      setActiveStep((prev) => (prev === 'all' ? 'all' : 'team_content'));
      toast.warning('Vui lòng mô tả mục tiêu nghiên cứu và nội dung thực hiện chính của đề tài.');
      return;
    }
    if (!acceptedLegal) {
      toast.warning(
        'Vui lòng tích xác nhận Cam kết Liêm chính học thuật và Quy định bảo vệ dữ liệu cá nhân (NĐ 13/2023/NĐ-CP) trước khi gửi.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const payload = isM05
        ? {
            projectType: subType,
            titleVi: titleVi.trim(),
            titleEn: titleEn.trim(),
            field,
            academicYear,
            proposedBudget: Number(proposedBudget || 0),
            members,
            supervisors,
            summary: summary.trim(),
            keywords: keywords.trim(),
          }
        : {
            recordCategory: subType,
            titleVi: titleVi.trim(),
            titleEn: titleEn.trim(),
            level,
            field,
            researchTypes,
            academicYear,
            durationMonths: Number(durationMonths) || 12,
            proposedBudget: Number(proposedBudget || 0),
            counterpartBudget: Number(counterpartBudget || 0),
            counterpartSource: counterpartSource.trim(),
            partnerOrganization: partnerName.trim() ? { name: partnerName.trim() } : undefined,
            thesisDetails: {
              urgencyAndOverview: urgencyAndOverview.trim(),
              objectives: summary.trim(),
              methodology: methodology.trim(),
            },
            outputs: {
              scientific: {
                enabled: Boolean(scientificOut.trim()),
                description: scientificOut.trim(),
              },
              training: {
                enabled: Boolean(trainingOut.trim()),
                description: trainingOut.trim(),
              },
              application: {
                enabled: Boolean(applicationOut.trim()),
                description: applicationOut.trim(),
              },
            },
            members,
            summary: summary.trim(),
            keywords: keywords.trim(),
          };

      const res = await onSubmitProposal?.(payload);
      if (res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles(refModule, res.data._id, pendingFiles);
      }
      clearProposalDraft(refModule, user?._id);
      setLastAutoSavedAt(null);
      setRestorableDraft(null);
      toast.success(res?.message || 'Đã gửi đề xuất đề tài trực tuyến thành công!');
      onClose?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const stepOrder = ['general', 'team_content', 'outputs_media'];
  const currentStepIdx = stepOrder.indexOf(activeStep);
  const showGeneral = activeStep === 'all' || activeStep === 'general';
  const showTeamContent = activeStep === 'all' || activeStep === 'team_content';
  const showOutputsMedia = activeStep === 'all' || activeStep === 'outputs_media';

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      title={
        isM05
          ? 'Đăng ký Đề xuất Đề tài NCKH & Khởi nghiệp Sinh viên'
          : 'Đăng ký Thuyết minh Đề xuất Đề tài NCKH Giảng viên'
      }
      description={`Quy trình 3 cấp: Gửi thuyết minh & đa phương tiện → Hội đồng Khoa (${user?.unit?.name || 'Khoa'}) sơ duyệt → Phòng QLKH&XB phê duyệt Quyết định & Hợp đồng NCKH.`}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {activeStep !== 'all' && currentStepIdx > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={ArrowLeft}
                onClick={() => setActiveStep(stepOrder[currentStepIdx - 1])}
              >
                Bước trước
              </Button>
            )}
            {activeStep !== 'all' && currentStepIdx >= 0 && currentStepIdx < stepOrder.length - 1 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                rightIcon={ArrowRight}
                onClick={() => setActiveStep(stepOrder[currentStepIdx + 1])}
              >
                Bước tiếp theo
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <Button variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              size="sm"
              leftIcon={Send}
              loading={submitting}
              disabled={isWindowBlockedForUser}
              onClick={handleSend}
            >
              {isWindowBlockedForUser
                ? 'Đã đóng cổng nhận đề xuất'
                : 'Gửi Thuyết minh lên Trưởng khoa sơ duyệt'}
            </Button>
          </div>
        </div>
      }
    >
      <form onSubmit={handleSend} className="space-y-4">
        {/* DẢI TRẠNG THÁI ĐỢT MỞ / ĐÓNG CỔNG NHẬN HỒ SƠ THEO THỜI HẠN */}
        {proposalWindow && (
          <div
            className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
              !proposalWindow.canSubmit
                ? 'bg-rose-50/80 border-rose-200 text-rose-900 dark:bg-rose-500/12 dark:border-rose-400/35 dark:text-rose-200'
                : proposalWindow.isLate
                  ? 'bg-amber-50/80 border-amber-200 text-amber-900 dark:bg-amber-500/12 dark:border-amber-400/35 dark:text-amber-200'
                  : 'bg-emerald-50/75 border-emerald-200 text-emerald-950 dark:bg-emerald-500/12 dark:border-emerald-400/30 dark:text-emerald-100'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold">{proposalWindow.windowName}: </span>
                <span>{proposalWindow.message}</span>
                {!proposalWindow.canSubmit && isStaffOrAdmin && (
                  <span className="ml-1.5 font-semibold text-primary">
                    (Quyền Quản lý: Vẫn cho phép tạo hồ sơ ngoại lệ)
                  </span>
                )}
              </div>
            </div>
            {proposalWindow.canSubmit && proposalWindow.remainingMs !== null && (
              <Badge variant={proposalWindow.isLate ? 'warning' : 'success'}>
                {proposalWindow.isLate
                  ? 'Nộp bổ sung sau hạn'
                  : formatRemainingDurationVN(proposalWindow.remainingMs)}
              </Badge>
            )}
          </div>
        )}

        {/* HỘP KHÔI PHỤC BẢN NHÁP TỰ ĐỘNG KHI LỠ TẮT TAB / MẤT NGUỒN */}
        {restorableDraft && (
          <div className="p-3 rounded-2xl border border-amber-300 dark:border-amber-400/35 bg-amber-50/85 dark:bg-amber-500/12 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <History className="w-4 h-4 text-amber-700 dark:text-amber-300 mt-0.5 shrink-0" />
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold text-heading">
                  Phát hiện bản nháp thuyết minh đang viết dở (lưu lúc{' '}
                  {formatDateTimeVN(restorableDraft.savedAt)})
                </p>
                <p className="text-muted-foreground truncate">
                  {restorableDraft.titleVi
                    ? `Tên đề tài nháp: “${restorableDraft.titleVi}”`
                    : 'Đã lưu nội dung mục tiêu & thông tin kê khai trước đó'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={Trash2}
                onClick={handleDiscardDraft}
              >
                Xóa nháp
              </Button>
              <Button
                type="button"
                size="sm"
                leftIcon={RotateCcw}
                onClick={handleRestoreDraft}
              >
                Khôi phục bản nháp
              </Button>
            </div>
          </div>
        )}

        {/* THANH ĐỘ HOÀN THIỆN THÔNG MINH & ĐIỀU HƯỚNG 3 BƯỚC + ĐA PHƯƠNG TIỆN */}
        <div className="p-3 rounded-2xl border border-primary/20 bg-surface-subtle/85 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs font-bold text-heading">
                Độ hoàn thiện hồ sơ đề xuất:{' '}
                <strong className="text-primary tabular-nums">{completenessPct}%</strong>
              </span>
              <span className="text-[11px] text-muted-foreground hidden sm:inline">
                · Đơn vị sơ duyệt: <strong className="text-foreground">{user?.unit?.name || 'Khoa chuyên môn'}</strong>
              </span>
              {lastAutoSavedAt && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 text-[10.5px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    Đã tự lưu nháp {new Date(lastAutoSavedAt).toLocaleTimeString('vi-VN')}
                  </span>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveStep((prev) => (prev === 'all' ? 'general' : 'all'))}
              className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
            >
              {activeStep === 'all' ? 'Chuyển về chế độ từng bước gọn' : 'Mở toàn bộ trên 1 trang'}
            </button>
          </div>

          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#3447A5] to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.max(8, completenessPct)}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {completenessChecks.map((chk) => (
              <button
                key={chk.key}
                type="button"
                onClick={() => setActiveStep((prev) => (prev === 'all' ? 'all' : chk.step))}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold border transition-colors cursor-pointer ${
                  chk.done
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30'
                    : 'bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-heading'
                }`}
              >
                <CheckCircle2 className={`w-3 h-3 ${chk.done ? 'text-emerald-600 dark:text-emerald-300' : 'opacity-40'}`} />
                <span>{chk.label}</span>
              </button>
            ))}
          </div>

          {activeStep !== 'all' && (
            <div role="tablist" className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
              {[
                {
                  key: 'general',
                  label: '1. Định danh & Kinh phí',
                  icon: Layers,
                },
                {
                  key: 'team_content',
                  label: '2. Nhóm & Thuyết minh',
                  icon: Users,
                },
                {
                  key: 'outputs_media',
                  label: `3. Sản phẩm & Đa phương tiện (${pendingFiles.length})`,
                  icon: Film,
                },
              ].map((st) => {
                const StepIcon = st.icon;
                const active = activeStep === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveStep(st.key)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border transition-all cursor-pointer ${
                      active
                        ? 'bg-primary text-white border-primary shadow-xs'
                        : 'bg-card text-muted-foreground border-border hover:text-heading hover:border-primary/35'
                    }`}
                  >
                    <StepIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{st.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* ==================== BƯỚC 1: ĐỊNH DANH & KINH PHÍ GỢI Ý THÔNG MINH ==================== */}
        {showGeneral && (
          <div className="space-y-3.5">
            {isM05 ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <Select
                  label="Loại hình đề xuất SV"
                  value={subType}
                  onChange={(e) => handleSmartStudentTypeChange(e.target.value)}
                  options={[
                    { value: 'de_tai_nckh', label: 'Đề tài NCKH Sinh viên' },
                    { value: 'khoi_nghiep', label: 'Dự án Khởi nghiệp SV' },
                    { value: 'khac', label: 'Hoạt động NCKH SV khác' },
                  ]}
                />
                <Select
                  label="Năm học đăng ký"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  options={[
                    { value: '2026-2027', label: 'Năm học 2026–2027' },
                    { value: '2027-2028', label: 'Năm học 2027–2028' },
                  ]}
                />
                <CurrencyInput
                  label="Kinh phí đề xuất hỗ trợ (VNĐ)"
                  value={proposedBudget}
                  onValueChange={setProposedBudget}
                />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
                  <Select
                    label="Phân nhóm nhiệm vụ"
                    value={subType}
                    onChange={(e) => setSubType(e.target.value)}
                    options={[
                      { value: 'de_tai', label: 'Đề tài NCKH Giảng viên' },
                      { value: 'nhiem_vu', label: 'Nhiệm vụ KHCN&ĐMST đặt hàng' },
                    ]}
                  />
                  <Select
                    label="Cấp quản lý đề tài"
                    value={level}
                    onChange={(e) => handleSmartLevelChange(e.target.value)}
                    options={
                      levelOptions.length > 0
                        ? levelOptions
                        : [
                            { value: 'Cấp Khoa', label: 'Cấp Khoa / Cơ sở' },
                            { value: 'Cấp Trường', label: 'Cấp Trường' },
                            { value: 'Hợp tác Doanh nghiệp', label: 'Hợp tác Doanh nghiệp' },
                            { value: 'Cấp Bộ/Tỉnh', label: 'Cấp Bộ / Tỉnh' },
                            { value: 'Cấp Quốc gia', label: 'Cấp Quốc gia' },
                          ]
                    }
                  />
                  <Select
                    label="Năm học đăng ký"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    options={[
                      { value: '2026-2027', label: 'Năm học 2026–2027' },
                      { value: '2027-2028', label: 'Năm học 2027–2028' },
                    ]}
                  />
                  <Select
                    label="Thời gian thực hiện"
                    value={durationMonths}
                    onChange={(e) => setDurationMonths(e.target.value)}
                    options={[
                      { value: '6', label: '06 tháng' },
                      { value: '12', label: '12 tháng (Chuẩn cấp Trường)' },
                      { value: '18', label: '18 tháng' },
                      { value: '24', label: '24 tháng (Đề tài trọng điểm / Cấp Bộ)' },
                      { value: '36', label: '36 tháng' },
                    ]}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <CurrencyInput
                    label="Dự toán Ngân sách Trường cấp"
                    value={proposedBudget}
                    onValueChange={setProposedBudget}
                  />
                  <CurrencyInput
                    label="Kinh phí đối ứng / Tài trợ ngoài"
                    value={counterpartBudget}
                    onValueChange={setCounterpartBudget}
                  />
                  <Input
                    label="Nguồn đối ứng & Đơn vị phối hợp"
                    value={partnerName || counterpartSource}
                    onChange={(e) => {
                      setPartnerName(e.target.value);
                      setCounterpartSource(e.target.value);
                    }}
                    placeholder="VD: Bệnh viện ĐK Hòa Bình / DN đối tác..."
                  />
                </div>
              </>
            )}

            {/* Khung Gợi ý Định mức Thông minh theo Cấp đề tài / Loại hình */}
            <div className="px-3.5 py-2.5 rounded-xl bg-accent-soft/65 border border-primary/20 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="text-foreground">
                  <strong className="text-primary">Gợi ý thông minh:</strong> {advisor.outputHint}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Chọn nhanh KP:</span>
                {advisor.budgetPresets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setProposedBudget(String(amt))}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer tabular-nums ${
                      Number(proposedBudget) === amt
                        ? 'bg-primary text-white border-primary'
                        : 'bg-card text-primary border-primary/25 hover:bg-primary/10'
                    }`}
                  >
                    {(amt / 1_000_000).toLocaleString('vi-VN')} triệu
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Tên đề tài nghiên cứu đề xuất (Tiếng Việt)"
              required
              value={titleVi}
              onChange={(e) => setTitleVi(e.target.value)}
              placeholder="Nhập đầy đủ tên đề tài nghiên cứu theo chuẩn văn phong khoa học..."
            />

            {/* CẢNH BÁO TRÙNG LẶP ĐỀ TÀI TRONG KHO DỮ LIỆU 5 NĂM GẦN NHẤT (DEBOUNCE 500MS) */}
            {similarMatches.length > 0 && (
              <div
                role="status"
                className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-400/35 bg-amber-50/75 dark:bg-amber-500/12 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                    <span>
                      Đối sánh kho đề tài 5 năm VHB: Phát hiện {similarMatches.length} đề tài có tên / hướng nghiên cứu tương đồng
                    </span>
                  </p>
                  <span className="text-[11px] text-amber-800/80 dark:text-amber-300/80 hidden sm:inline">
                    Vui lòng nêu rõ điểm mới trong thuyết minh
                  </span>
                </div>
                <div className="space-y-1.5">
                  {similarMatches.map((m) => (
                    <div
                      key={`${m.groupLabel}-${m.code}`}
                      className="p-2.5 rounded-lg bg-card border border-border flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-heading leading-snug">
                          <span className="font-mono text-primary mr-1.5">{m.code}</span>
                          {m.titleVi}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {m.groupLabel} · Năm học: <strong>{m.academicYear}</strong> · {m.unitName} · Chủ nhiệm: <strong>{m.leaderName}</strong> ({m.statusLabel})
                        </p>
                      </div>
                      <Badge variant={m.severity === 'high' ? 'danger' : 'warning'}>
                        {m.similarityPct}% tương đồng
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Tên đề tài Tiếng Anh"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="English research project title..."
              />
              {fieldOptions.length > 0 ? (
                <Select
                  label="Lĩnh vực Khoa học & Công nghệ"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                  options={fieldOptions}
                />
              ) : (
                <Input
                  label="Lĩnh vực Khoa học & Công nghệ"
                  value={field}
                  onChange={(e) => setField(e.target.value)}
                />
              )}
            </div>

            {!isM05 && (
              <div>
                <span className="block text-[13px] font-semibold text-heading mb-1.5">
                  Loại hình nghiên cứu KHCN
                </span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { value: 'co_ban', label: 'Nghiên cứu cơ bản' },
                    { value: 'ung_dung', label: 'Nghiên cứu ứng dụng' },
                    { value: 'trien_khai', label: 'Triển khai thực nghiệm & Chuyển giao' },
                  ].map((rt) => {
                    const active = researchTypes.includes(rt.value);
                    return (
                      <button
                        key={rt.value}
                        type="button"
                        onClick={() => toggleProposalResearchType(rt.value)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-white border-primary'
                            : 'bg-card text-muted-foreground border-border hover:text-heading'
                        }`}
                      >
                        {rt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== BƯỚC 2: NHÓM THỰC HIỆN & NỘI DUNG THUYẾT MINH ==================== */}
        {showTeamContent && (
          <div className="space-y-3.5">
            <PersonSnapshotPicker
              label={
                isM05
                  ? 'Nhóm Sinh viên đăng ký thực hiện (01 SV Chủ nhiệm)'
                  : 'Nhóm Giảng viên & Nghiên cứu viên thực hiện (01 Chủ nhiệm đề tài)'
              }
              items={members}
              onChange={setMembers}
              studentMode={isM05}
              personTypeFilter={isM05 ? 'student' : 'lecturer'}
              defaultRole="chu_nhiem"
              roleOptions={
                isM05
                  ? [
                      { value: 'chu_nhiem', label: 'SV Chủ nhiệm' },
                      { value: 'thanh_vien', label: 'SV Thành viên' },
                    ]
                  : [
                      { value: 'chu_nhiem', label: 'Chủ nhiệm đề tài' },
                      { value: 'thu_ky', label: 'Thư ký khoa học' },
                      { value: 'thanh_vien_chinh', label: 'Thành viên chính' },
                      { value: 'thanh_vien', label: 'Thành viên tham gia' },
                    ]
              }
            />

            {isM05 && (
              <PersonSnapshotPicker
                label="Giảng viên hướng dẫn dự kiến (Tối đa 02 GVHD)"
                items={supervisors}
                onChange={(list) => setSupervisors(list.slice(0, 2))}
                personTypeFilter="lecturer"
                defaultRole="gvhd_1"
                roleOptions={[
                  { value: 'gvhd_1', label: 'GVHD chính (1)' },
                  { value: 'gvhd_2', label: 'GVHD 2 (Đồng HD)' },
                ]}
              />
            )}

            {!isM05 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Textarea
                  label="Tính cấp thiết & Tổng quan tình hình nghiên cứu"
                  rows={3}
                  value={urgencyAndOverview}
                  onChange={(e) => setUrgencyAndOverview(e.target.value)}
                  placeholder="Nêu khoảng trống nghiên cứu trong/ngoài nước và nhu cầu thực tiễn tại Trường/địa phương..."
                />
                <Textarea
                  label="Cách tiếp cận & Phương pháp nghiên cứu"
                  rows={3}
                  value={methodology}
                  onChange={(e) => setMethodology(e.target.value)}
                  placeholder="Phương pháp thu thập dữ liệu, mô hình thực nghiệm, cỡ mẫu khảo sát..."
                />
              </div>
            )}

            <Textarea
              label={
                isM05
                  ? 'Tóm tắt tính cấp thiết, mục tiêu nghiên cứu & sản phẩm dự kiến của nhóm SV'
                  : 'Mục tiêu nghiên cứu & Nội dung triển khai chủ yếu'
              }
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Trình bày mục tiêu tổng quát, mục tiêu cụ thể và các nội dung công việc theo giai đoạn..."
            />
          </div>
        )}

        {/* ==================== BƯỚC 3: SẢN PHẨM CAM KẾT & ĐA PHƯƠNG TIỆN ĐÍNH KÈM ==================== */}
        {showOutputsMedia && (
          <div className="space-y-3.5">
            {!isM05 && (
              <div className="p-3.5 rounded-xl border border-border bg-surface-subtle space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-heading">
                    Sản phẩm Khoa học – Đào tạo – Ứng dụng cam kết khi nghiệm thu (Dạng I, II, III)
                  </p>
                  {!scientificOut && advisor.defaultScientific && (
                    <button
                      type="button"
                      onClick={() => {
                        setScientificOut(advisor.defaultScientific);
                        if (!trainingOut) setTrainingOut('Hỗ trợ hướng dẫn 01 nhóm Sinh viên NCKH');
                        if (!applicationOut)
                          setApplicationOut(
                            partnerName
                              ? `Chuyển giao quy trình/sản phẩm ứng dụng tại ${partnerName}`
                              : 'Báo cáo tổng kết & mô hình/quy trình ứng dụng thực tế tại Trường'
                          );
                      }}
                      className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Điền nhanh mẫu sản phẩm chuẩn {level}</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Dạng I · Công bố Khoa học"
                    value={scientificOut}
                    onChange={(e) => setScientificOut(e.target.value)}
                    placeholder="VD: 01 bài Scopus/ISSN..."
                  />
                  <Input
                    label="Dạng II · Đào tạo & SHTT"
                    value={trainingOut}
                    onChange={(e) => setTrainingOut(e.target.value)}
                    placeholder="VD: Hướng dẫn 01 nhóm SV / Sách..."
                  />
                  <Input
                    label="Dạng III · Ứng dụng / Chuyển giao"
                    value={applicationOut}
                    onChange={(e) => setApplicationOut(e.target.value)}
                    placeholder="VD: Phần mềm, quy trình, báo cáo..."
                  />
                </div>
              </div>
            )}

            <Input
              label="Từ khóa nghiên cứu"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="VD: Trí tuệ nhân tạo, Dược liệu Hòa Bình, Kinh tế số..."
            />

            <FormEvidenceSection
              refModule={refModule}
              pendingFiles={pendingFiles}
              onPendingFilesChange={setPendingFiles}
              canEdit
              defaultEvidenceType="thuyet_minh"
              title="Đính kèm Đa phương tiện & Thuyết minh (PDF, Ảnh, Video Demo MP4, Audio, Google Drive, YouTube, GitHub)"
            />
          </div>
        )}

        {/* Cam kết Pháp lý, Liêm chính Học thuật & Bảo vệ Dữ liệu Cá nhân (NĐ 13/2023/NĐ-CP) */}
        <div className="p-3 rounded-xl border border-border bg-surface-subtle/90 flex items-start gap-2.5 text-xs">
          <input
            id="proposal-legal-consent"
            type="checkbox"
            checked={acceptedLegal}
            onChange={(e) => setAcceptedLegal(e.target.checked)}
            className="mt-0.5 rounded border-border text-primary focus:ring-primary shrink-0"
          />
          <label htmlFor="proposal-legal-consent" className="text-muted-foreground leading-relaxed cursor-pointer">
            Tôi cam kết hồ sơ đề xuất tuân thủ <strong className="text-heading">Quy định Liêm chính học thuật</strong> (không đạo văn, trung thực số liệu, không xâm phạm quyền SHTT) và đồng thuận xử lý dữ liệu học thuật theo{' '}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setLegalModalOpen(true);
              }}
              className="font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Scale className="w-3 h-3" />
              <span>Nghị định 13/2023/NĐ-CP &amp; Quy chế KHCN VHB</span>
            </button>
            .
          </label>
        </div>
      </form>

      <LegalComplianceModal
        open={legalModalOpen}
        onClose={() => setLegalModalOpen(false)}
        initialTab="integrity"
      />
    </Modal>
  );
}

/**
 * 3. Hộp thoại Xuất Tự động Giấy Chứng nhận NCKH, Quyết định Nghiệm thu & Biên bản Họp Hội đồng (PDF A4 & Word kèm Mã QR xác thực).
 */
export function CertificateAndDecisionModal({
  open,
  onClose,
  record,
  refModule = 'M04',
  initialDocType = 'certificate',
}) {
  const isM05 = refModule === 'M05' || record?.refModule === 'M05' || record?.actorGroup === 'student';
  const [docType, setDocType] = useState(initialDocType);

  useEffect(() => {
    if (open) {
      setDocType(initialDocType || (isM05 ? 'certificate' : 'decision'));
    }
  }, [open, initialDocType, isM05]);

  if (!record) return null;

  const leader =
    (record.members || []).find((m) => m.role === 'chu_nhiem') || record.members?.[0] || {};
  const otherMembers = (record.members || []).filter((m) => m !== leader);
  const supervisors = record.supervisors || [];
  const council = record.councilEvaluation || {};
  const unitName = record.unitId?.name || leader.unitName || 'Trường Đại học Victoria Hòa Bình';
  const gradeText = council.gradeLabel || 'Đạt yêu cầu nghiệm thu';
  const decisionNo =
    council.decisionNumber ||
    record.proposalWorkflow?.officialDecisionNo ||
    `${record.code}/QĐ-VHB-QLKH`;

  const awardLine = [
    record.awards?.schoolAward && AWARD_TEXT[record.awards.schoolAward]
      ? `${AWARD_TEXT[record.awards.schoolAward]} NCKH Sinh viên Cấp Trường`
      : '',
    record.awards?.ministryAward && AWARD_TEXT[record.awards.ministryAward]
      ? `${AWARD_TEXT[record.awards.ministryAward]} Cấp Bộ`
      : '',
    record.awards?.otherAward || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const certMeta = buildOfficialCertificateMeta({
    code: record.code,
    academicYear: record.academicYear || '2026-2027',
    gradeCode: council.gradeCode || '',
    gradeLabel: council.gradeLabel || '',
    awardsText: awardLine,
    awards: record.awards || null,
    categoryKey: isM05 ? 'student_project' : 'lecturer_project',
  });

  const verifyUrl = `${typeof window !== 'undefined' ? window.location.origin : 'https://vhbiris.io.vn'}/xac-thuc/${encodeURIComponent(certMeta.certificateSerial)}`;
  const qrPayload = verifyUrl;
  const qrSvg = buildQrSvgMarkup(qrPayload, 108);

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();

  const buildPrintableDocumentHtml = () => {
    const commonCss = `
      @page { size: A4 portrait; margin: 18mm 16mm 18mm 20mm; }
      body { font-family: "Times New Roman", Times, serif; font-size: 13pt; color: #111827; line-height: 1.5; margin: 0; }
      table { width: 100%; border-collapse: collapse; }
      .header-tbl td { vertical-align: top; text-align: center; }
      .cert-frame { border: 3px double #1C2766; padding: 22px 26px; border-radius: 4px; }
      .title-main { text-align: center; font-weight: bold; color: #141B45; margin: 18px 0 6px; font-size: 18pt; text-transform: uppercase; }
      .subtitle { text-align: center; font-style: italic; margin-bottom: 16px; font-size: 12pt; }
      .data-tbl th, .data-tbl td { border: 1px solid #374151; padding: 6px 8px; font-size: 12pt; text-align: left; }
      .data-tbl th { background: #EEF2FF; font-weight: bold; text-align: center; }
      .qr-box { text-align: center; font-size: 9.5pt; color: #374151; }
    `;

    const nationalHeader = `
      <table class="header-tbl">
        <tr>
          <td style="width:46%">
            <div style="font-size:11.5pt;">BỘ GIÁO DỤC VÀ ĐÀO TẠO</div>
            <div style="font-weight:bold;font-size:12pt;">TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH</div>
            <div style="width:110px;border-bottom:1px solid #000;margin:4px auto;"></div>
            <div style="font-size:11pt;margin-top:4px;">Số: ${decisionNo}</div>
          </td>
          <td style="width:54%">
            <div style="font-weight:bold;font-size:12pt;">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div style="font-weight:bold;font-size:12.5pt;">Độc lập - Tự do - Hạnh phúc</div>
            <div style="width:150px;border-bottom:1px solid #000;margin:4px auto;"></div>
            <div style="font-style:italic;font-size:11.5pt;margin-top:4px;">Hòa Bình, ngày ${dd} tháng ${mm} năm ${yyyy}</div>
          </td>
        </tr>
      </table>
    `;

    const footerWithQr = (signerTitle = 'HIỆU TRƯỞNG') => `
      <table style="margin-top:24px;">
        <tr>
          <td style="width:45%;vertical-align:top;" class="qr-box">
            <div style="display:inline-block;padding:6px;border:1px solid #CBD5E1;background:#fff;">${qrSvg}</div>
            <div style="margin-top:4px;font-weight:bold;">MÃ QR XÁC THỰC HỒ SƠ VHB IRIS</div>
            <div>Mã định danh: <b>${record.code}</b> · <b>vhbiris.io.vn/xac-thuc</b></div>
          </td>
          <td style="width:55%;vertical-align:top;text-align:center;">
            <div style="font-weight:bold;font-size:12.5pt;">${signerTitle}</div>
            <div style="font-style:italic;font-size:11pt;">(Ký, ghi rõ họ tên và đóng dấu)</div>
            <div style="height:82px;"></div>
            <div style="font-weight:bold;">HIỆU TRƯỞNG TRƯỜNG ĐH VICTORIA HÒA BÌNH</div>
          </td>
        </tr>
      </table>
    `;

    const contractNoText =
      record.contractNumber || `${record.code}/HĐ-KHCN-VHB`;

    if (docType === 'contract') {
      const schoolAmt = Number(record.schoolBudget ?? record.budget ?? 0);
      const counterpartAmt = Number(record.counterpartBudget ?? 0);
      const totalAmt = Number(record.budget ?? schoolAmt + counterpartAmt);
      return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>Hop_Dong_NCKH_${record.code}</title><style>${commonCss}</style></head><body>
        ${nationalHeader}
        <div class="title-main" style="font-size:15.5pt;">HỢP ĐỒNG NGHIÊN CỨU KHOA HỌC VÀ PHÁT TRIỂN CÔNG NGHỆ</div>
        <div class="subtitle">Số hợp đồng: <b>${contractNoText}</b> · Mã nhiệm vụ: <b>${record.code}</b></div>
        <p><i>Căn cứ Bộ luật Dân sự năm 2015, Luật Khoa học và Công nghệ và Luật Sở hữu trí tuệ hiện hành;</i></p>
        <p><i>Căn cứ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân và Quy chế Quản lý KH&amp;CN Trường Đại học Victoria Hòa Bình,</i></p>
        <p><b>BÊN A (Cơ quan giao nhiệm vụ): TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH</b><br/>Đại diện: Hiệu trưởng Trường Đại học Victoria Hòa Bình – Đơn vị thường trực: Phòng Quản lý Khoa học và Xuất bản.</p>
        <p><b>BÊN B (Chủ nhiệm nhiệm vụ): ${formatPersonWithDegree(leader.academicDegree, leader.fullName)}</b> ${leader.code ? `(Mã cán bộ: <b>${leader.code}</b>)` : ''}<br/>Đơn vị chuyên môn: <b>${unitName}</b>${otherMembers.length > 0 ? ` · Thành viên tham gia: ${otherMembers.map((m) => m.fullName).join(', ')}` : ''}.</p>
        <p><b>Điều 1. Nội dung &amp; Thời hạn thực hiện:</b> Bên A giao và Bên B nhận thực hiện nhiệm vụ <i>“${record.titleVi}”</i> (${record.level || 'Cấp Trường'}, thời gian thực hiện: <b>${record.durationMonths || 12} tháng</b>, năm học <b>${record.academicYear || '2026-2027'}</b>).</p>
        <p><b>Điều 2. Sản phẩm cam kết giao nộp:</b><br/>
          - Sản phẩm Khoa học (Dạng I): ${record.outputs?.scientific?.description || 'Bài báo khoa học chuyên ngành & Báo cáo tổng kết'}.<br/>
          - Sản phẩm Đào tạo &amp; SHTT (Dạng II): ${record.outputs?.training?.description || 'Hỗ trợ đào tạo / hướng dẫn sinh viên NCKH'}.<br/>
          - Sản phẩm Ứng dụng / Chuyển giao (Dạng III): ${record.outputs?.application?.description || 'Quy trình / mô hình ứng dụng thực tiễn'}.
        </p>
        <p><b>Điều 3. Kinh phí &amp; Phương thức giải ngân đối soát 2 phía:</b> Tổng kinh phí thực hiện: <b>${formatCurrencyVND(totalAmt)}</b> (Trong đó: Ngân sách Trường cấp <b>${formatCurrencyVND(schoolAmt)}</b>${counterpartAmt > 0 ? `; Kinh phí đối ứng <b>${formatCurrencyVND(counterpartAmt)}</b> từ ${record.counterpartSource || 'đơn vị phối hợp'}` : ''}). Kinh phí được giải ngân theo tiến độ và xác nhận điện tử 02 phía theo Thông tư 03/2023/TT-BTC.</p>
        <p><b>Điều 4. Quyền Sở hữu trí tuệ, Liêm chính học thuật &amp; Bảo mật dữ liệu:</b> Bên B cam kết tuyệt đối tuân thủ liêm chính khoa học, không đạo văn, bảo vệ dữ liệu cá nhân khảo sát theo Nghị định 13/2023/NĐ-CP. Quyền sở hữu tài sản trí tuệ phát sinh từ ngân sách Trường thuộc Trường Đại học Victoria Hòa Bình; nhóm tác giả hưởng quyền nhân thân và phân chia lợi ích theo Quy chế của Trường.</p>
        <table style="margin-top:20px;">
          <tr>
            <td style="width:34%;text-align:center;vertical-align:top;"><b>ĐẠI DIỆN BÊN B</b><br/><i>(Chủ nhiệm ký, ghi rõ họ tên)</i><div style="height:76px;"></div><b>${formatPersonWithDegree(leader.academicDegree, leader.fullName)}</b></td>
            <td style="width:30%;text-align:center;vertical-align:top;" class="qr-box"><div style="display:inline-block;padding:5px;border:1px solid #CBD5E1;background:#fff;">${qrSvg}</div><div style="margin-top:4px;font-weight:bold;">QR HỢP ĐỒNG ĐIỆN TỬ</div></td>
            <td style="width:36%;text-align:center;vertical-align:top;"><b>ĐẠI DIỆN BÊN A</b><br/><i>(Ký, ghi rõ họ tên và đóng dấu)</i><div style="height:76px;"></div><b>HIỆU TRƯỞNG</b></td>
          </tr>
        </table>
      </body></html>`;
    }

    if (docType === 'liquidation') {
      return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>Thanh_Ly_Hop_Dong_${record.code}</title><style>${commonCss}</style></head><body>
        ${nationalHeader}
        <div class="title-main" style="font-size:15.5pt;">BIÊN BẢN NGHIỆM THU VÀ THANH LÝ HỢP ĐỒNG NCKH</div>
        <div class="subtitle">(Kèm theo Hợp đồng NCKH số <b>${contractNoText}</b> · Mã đề tài: <b>${record.code}</b>)</div>
        <p><b>1. Tên nhiệm vụ KH&amp;CN:</b> <i>“${record.titleVi}”</i> – Đơn vị: <b>${unitName}</b>.</p>
        <p><b>2. Chủ nhiệm thực hiện (Bên B):</b> <b>${formatPersonWithDegree(leader.academicDegree, leader.fullName)}</b>.</p>
        <p><b>3. Đánh giá kết quả thực hiện chuyên môn:</b> Đề tài đã được Hội đồng KH&amp;CN đánh giá nghiệm thu theo Quyết định số <b>${decisionNo}</b> với điểm trung bình <b>${council.averageScore ?? '—'}/100</b> – Xếp loại: <b>${gradeText}</b>. Đã giao nộp đầy đủ báo cáo tổng kết và minh chứng sản phẩm.</p>
        <p><b>4. Đối soát quyết toán tài chính 2 phía:</b> Tổng kinh phí phê duyệt: <b>${formatCurrencyVND(record.budget ?? 0)}</b> · Tổng kinh phí đã giải ngân và xác nhận thực nhận 2 phía: <b>${formatCurrencyVND(record.confirmedDisbursedAmount ?? record.disbursedAmount ?? 0)}</b>.</p>
        <p><b>5. Kết luận thanh lý:</b> Hai bên thống nhất thanh lý Hợp đồng NCKH số <b>${contractNoText}</b> kể từ ngày ký. Hồ sơ được khóa lưu trữ điện tử phục vụ công tác kiểm định chất lượng giáo dục đại học.</p>
        <table style="margin-top:20px;">
          <tr>
            <td style="width:34%;text-align:center;vertical-align:top;"><b>CHỦ NHIỆM ĐỀ TÀI (BÊN B)</b><br/><i>(Ký, ghi rõ họ tên)</i><div style="height:76px;"></div><b>${formatPersonWithDegree(leader.academicDegree, leader.fullName)}</b></td>
            <td style="width:30%;text-align:center;vertical-align:top;" class="qr-box"><div style="display:inline-block;padding:5px;border:1px solid #CBD5E1;background:#fff;">${qrSvg}</div><div style="margin-top:4px;font-weight:bold;">QR XÁC THỰC THANH LÝ</div></td>
            <td style="width:36%;text-align:center;vertical-align:top;"><b>ĐẠI DIỆN TRƯỜNG ĐH VICTORIA HÒA BÌNH</b><br/><i>(Ký, ghi rõ họ tên và đóng dấu)</i><div style="height:76px;"></div><b>HIỆU TRƯỞNG</b></td>
          </tr>
        </table>
      </body></html>`;
    }

    if (docType === 'certificate') {
      return buildPrintableMeritCertificateHtml({
        code: record.code,
        title: record.titleVi,
        titleEn: record.titleEn || '',
        unitName,
        schoolName: 'Trường Đại học Victoria Hòa Bình',
        academicYear: record.academicYear || '2026-2027',
        leaderLabel: isM05 ? 'Sinh viên chủ nhiệm đề tài' : 'Chủ nhiệm đề tài',
        leaderName: formatPersonWithDegree(leader.academicDegree, leader.fullName),
        identifierExtra: [
          leader.code ? `Mã số: ${leader.code}` : '',
          leader.studentClass ? `Lớp: ${leader.studentClass}` : '',
        ]
          .filter(Boolean)
          .join(' · '),
        coContributors: otherMembers.map((m) => m.fullName).filter(Boolean),
        supervisors: supervisors
          .map((s) => formatPersonWithDegree(s.academicDegree, s.fullName))
          .filter(Boolean),
        decisionNumber: decisionNo,
        gradeCode: council.gradeCode || '',
        gradeLabel: council.gradeLabel || '',
        averageScore: council.averageScore ?? null,
        awardsText: awardLine,
        categoryKey: isM05 ? 'student_project' : 'lecturer_project',
        certificateMeta: certMeta,
      });
    }

    if (docType === 'minutes') {
      const memberRows = (council.members || [])
        .map(
          (cm, idx) => `
          <tr>
            <td style="text-align:center">${idx + 1}</td>
            <td>${formatPersonWithDegree(cm.academicDegree, cm.fullName)}</td>
            <td>${COUNCIL_ROLE_TEXT[cm.role] || cm.role}</td>
            <td style="text-align:center;font-weight:bold;">${cm.score ?? '—'}</td>
            <td>${cm.comment || 'Đồng ý nghiệm thu'}</td>
          </tr>`
        )
        .join('');

      return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>Bien_Ban_Hoi_Dong_${record.code}</title><style>${commonCss}</style></head><body>
        ${nationalHeader}
        <div class="title-main" style="font-size:15.5pt;">BIÊN BẢN HỌP HỘI ĐỒNG ĐÁNH GIÁ NGHIỆM THU ĐỀ TÀI KHCN</div>
        <div class="subtitle">(Theo Quyết định thành lập Hội đồng số ${decisionNo})</div>
        <p><b>1. Tên đề tài:</b> ${record.titleVi} (Mã số: <b>${record.code}</b>)</p>
        <p><b>2. Chủ nhiệm thực hiện:</b> ${formatPersonWithDegree(leader.academicDegree, leader.fullName)} – Đơn vị: ${unitName}</p>
        <p><b>3. Bảng tổng hợp phiếu chấm điểm của các thành viên Hội đồng:</b></p>
        <table class="data-tbl">
          <thead>
            <tr>
              <th style="width:45px;">STT</th>
              <th>Họ và tên thành viên Hội đồng</th>
              <th style="width:150px;">Chức danh HĐ</th>
              <th style="width:90px;">Điểm chấm</th>
              <th>Nhận xét / Ý kiến phản biện</th>
            </tr>
          </thead>
          <tbody>
            ${memberRows || '<tr><td colspan="5" style="text-align:center">Chưa cập nhật danh sách phiếu chấm thành viên</td></tr>'}
          </tbody>
        </table>
        <p style="margin-top:14px;"><b>4. Kết luận của Hội đồng:</b> Điểm trung bình cộng: <b>${council.averageScore ?? '—'} / 100 điểm</b> – Xếp loại nghiệm thu: <b>${gradeText}</b>.</p>
        <p><b>Ý kiến kết luận chung:</b> ${council.notes || council.comments || 'Hội đồng nhất trí thông qua kết quả nghiệm thu đề tài.'}</p>
        ${footerWithQr('CHỦ TỊCH HỘI ĐỒNG NGHIỆM THU')}
      </body></html>`;
    }

    // Default: Quyết định Công nhận Kết quả Nghiệm thu (decision)
    return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><title>Quyet_Dinh_Nghiem_Thu_${record.code}</title><style>${commonCss}</style></head><body>
      ${nationalHeader}
      <div class="title-main" style="font-size:16pt;">QUYẾT ĐỊNH</div>
      <div style="text-align:center;font-weight:bold;margin-bottom:14px;">Về việc công nhận kết quả nghiệm thu ${isM05 ? 'Đề tài Nghiên cứu Khoa học Sinh viên' : 'Đề tài Khoa học và Công nghệ cấp Trường'} năm học ${record.academicYear || '2026-2027'}</div>
      <p style="text-align:center;font-weight:bold;">HIỆU TRƯỞNG TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH</p>
      <p><i>Căn cứ Luật Giáo dục đại học và Luật Khoa học và Công nghệ hiện hành;</i></p>
      <p><i>Căn cứ Quy chế Quản lý hoạt động Khoa học Công nghệ của Trường Đại học Victoria Hòa Bình;</i></p>
      <p><i>Xét Biên bản họp Hội đồng đánh giá nghiệm thu và đề nghị của Trưởng phòng Quản lý Khoa học và Xuất bản,</i></p>
      <p style="text-align:center;font-weight:bold;margin:12px 0;">QUYẾT ĐỊNH:</p>
      <p><b>Điều 1.</b> Công nhận kết quả nghiệm thu ${isM05 ? 'đề tài NCKH Sinh viên' : 'đề tài/nhiệm vụ KHCN'} mã số <b>${record.code}</b>: <i>“${record.titleVi}”</i> thuộc <b>${unitName}</b>, do <b>${formatPersonWithDegree(leader.academicDegree, leader.fullName)}</b> làm Chủ nhiệm${supervisors.length > 0 ? ` (${supervisors.map((s) => formatPersonWithDegree(s.academicDegree, s.fullName)).join(', ')} hướng dẫn)` : ''}.</p>
      <p><b>Điều 2.</b> Kết quả xếp loại nghiệm thu: <b>${gradeText}</b> (${council.averageScore ?? '—'}/100 điểm). Kinh phí được duyệt quyết toán theo quy định: <b>${formatCurrencyVND(record.budget ?? 0)}</b> (Đã đối soát giải ngân: <b>${formatCurrencyVND(record.disbursedAmount ?? 0)}</b>).</p>
      <p><b>Điều 3.</b> Trưởng phòng Quản lý Khoa học và Xuất bản, Trưởng phòng Tài chính – Kế toán, Trưởng đơn vị <b>${unitName}</b> và các cá nhân có tên tại Điều 1 chịu trách nhiệm thi hành Quyết định này kể từ ngày ký./.</p>
      ${footerWithQr('HIỆU TRƯỞNG')}
    </body></html>`;
  };

  const handlePrintPdf = () => {
    const html = buildPrintableDocumentHtml();
    const win = window.open('', '_blank', 'width=980,height=860');
    if (!win) {
      toast.warning('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép để in PDF A4.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  const handleDownloadWord = () => {
    const html = buildPrintableDocumentHtml();
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const prefix =
      docType === 'certificate'
        ? 'Giay_Chung_Nhan'
        : docType === 'minutes'
          ? 'Bien_Ban_Hoi_Dong'
          : docType === 'contract'
            ? 'Hop_Dong_NCKH'
            : docType === 'liquidation'
              ? 'Thanh_Ly_Hop_Dong'
              : 'Quyet_Dinh_Nghiem_Thu';
    a.download = `${prefix}_${record.code}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Đã tải tệp Word (${prefix}_${record.code}.doc) kèm mã QR xác thực.`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={`Xuất Văn bản Pháp lý, Hợp đồng & Chứng nhận kèm Mã QR – ${record.code}`}
      description="Biểu mẫu hành chính & pháp lý chuẩn Nghị định 30/2020/NĐ-CP, Thông tư 03/2023/TT-BTC và Nghị định 13/2023/NĐ-CP tích hợp mã QR Vector xác thực."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={ExternalLink}
            onClick={() =>
              window.open(`/xac-thuc/${encodeURIComponent(certMeta.certificateSerial)}`, '_blank')
            }
          >
            Mở Cổng Xác thực QR
          </Button>
          <Button variant="secondary" size="sm" leftIcon={FileDown} onClick={handleDownloadWord}>
            Tải bản Word (.doc)
          </Button>
          <Button size="sm" leftIcon={Printer} onClick={handlePrintPdf}>
            In / Xuất PDF Khổ A4
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Bộ chọn các loại văn bản pháp lý xuất tự động */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isM05 ? 'lg:grid-cols-3' : 'lg:grid-cols-5'} gap-2`}>
          {[
            ...(!isM05
              ? [
                  {
                    key: 'contract',
                    icon: Handshake,
                    title: 'Hợp đồng NCKH',
                    desc: 'Hợp đồng giao nhiệm vụ Bên A – Bên B',
                  },
                ]
              : []),
            {
              key: 'certificate',
              icon: Award,
              title: certMeta.isMeritAward
                ? isM05
                  ? 'Giấy khen NCKH SV'
                  : 'Giấy khen KH&CN'
                : isM05
                  ? 'Giấy chứng nhận NCKH SV'
                  : 'Giấy chứng nhận hoàn thành',
              desc: `Số hiệu: ${certMeta.certificateSerial}`,
            },
            {
              key: 'decision',
              icon: FileSignature,
              title: 'Quyết định nghiệm thu',
              desc: 'Chuẩn Điều 1 – Điều 2 – Điều 3 NĐ 30/2020',
            },
            {
              key: 'minutes',
              icon: ClipboardCheck,
              title: 'Biên bản & Bảng điểm HĐ',
              desc: 'Tổng hợp phiếu chấm từng thành viên Hội đồng',
            },
            ...(!isM05
              ? [
                  {
                    key: 'liquidation',
                    icon: ShieldCheck,
                    title: 'Thanh lý Hợp đồng',
                    desc: 'Đối soát nghiệm thu & quyết toán 2 phía',
                  },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = docType === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setDocType(tab.key)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-primary bg-accent-soft shadow-xs'
                    : 'border-border bg-card hover:bg-muted'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-xs font-bold text-heading">{tab.title}</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">{tab.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Bản xem trước trực quan ngay trong Modal (Tab Giấy khen hiển thị nguyên bản Bằng khen khung vàng kim; các văn bản khác giữ chuẩn A4 hành chính) */}
        {docType === 'certificate' ? (
          <div className="max-h-[60vh] overflow-y-auto pr-0.5">
            <OfficialMeritCertificateView
              code={record.code}
              title={record.titleVi}
              titleEn={record.titleEn || ''}
              unitName={unitName}
              schoolName="Trường Đại học Victoria Hòa Bình"
              academicYear={record.academicYear || '2026-2027'}
              leaderLabel={isM05 ? 'Sinh viên chủ nhiệm đề tài' : 'Chủ nhiệm đề tài'}
              leaderName={formatPersonWithDegree(leader.academicDegree, leader.fullName)}
              identifierExtra={[
                leader.code ? `Mã số: ${leader.code}` : '',
                leader.studentClass ? `Lớp: ${leader.studentClass}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              coContributors={otherMembers.map((m) => m.fullName).filter(Boolean)}
              supervisors={supervisors
                .map((s) => formatPersonWithDegree(s.academicDegree, s.fullName))
                .filter(Boolean)}
              decisionNumber={decisionNo}
              gradeCode={council.gradeCode || ''}
              gradeLabel={council.gradeLabel || ''}
              averageScore={council.averageScore ?? null}
              awardsText={awardLine}
              categoryKey={isM05 ? 'student_project' : 'lecturer_project'}
              certificateMeta={certMeta}
              isOfficiallyVerified={
                record.status === 'da_nghiem_thu' || record.status === 'dang_thuc_hien'
              }
            />
          </div>
        ) : (
        <div className="rounded-2xl border border-border bg-white text-slate-900 p-5 sm:p-7 shadow-xs max-h-[58vh] overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-center text-xs border-b border-slate-200 pb-3">
            <div>
              <p className="uppercase text-slate-600">Bộ Giáo dục và Đào tạo</p>
              <p className="font-bold uppercase text-slate-900">Trường Đại học Victoria Hòa Bình</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Số: {decisionNo}</p>
            </div>
            <div>
              <p className="font-bold uppercase text-slate-900">Cộng hòa Xã hội Chủ nghĩa Việt Nam</p>
              <p className="font-bold text-slate-900">Độc lập - Tự do - Hạnh phúc</p>
              <p className="italic text-[11px] text-slate-500 mt-0.5">
                Hòa Bình, ngày {dd} tháng {mm} năm {yyyy}
              </p>
            </div>
          </div>

          <div className="text-center space-y-1">
            <h3 className="text-lg font-extrabold uppercase text-[#141B45]">
              {docType === 'certificate'
                ? 'GIẤY CHỨNG NHẬN NGHIÊN CỨU KHOA HỌC'
                : docType === 'minutes'
                  ? 'BIÊN BẢN HỌP HỘI ĐỒNG ĐÁNH GIÁ NGHIỆM THU'
                  : docType === 'contract'
                    ? 'HỢP ĐỒNG NGHIÊN CỨU KHOA HỌC & PHÁT TRIỂN CÔNG NGHỆ'
                    : docType === 'liquidation'
                      ? 'BIÊN BẢN NGHIỆM THU & THANH LÝ HỢP ĐỒNG NCKH'
                      : 'QUYẾT ĐỊNH CÔNG NHẬN KẾT QUẢ NGHIỆM THU ĐỀ TÀI'}
            </h3>
            <p className="text-xs italic text-slate-600">
              Mã hồ sơ: <strong className="font-mono text-slate-900">{record.code}</strong> · Năm
              học: <strong>{record.academicYear || '2026-2027'}</strong>
            </p>
          </div>

          <div className="text-xs sm:text-[13px] leading-relaxed space-y-2 text-slate-800">
            <p>
              <strong>Tên đề tài:</strong> “{record.titleVi}”
            </p>
            <p>
              <strong>Chủ nhiệm thực hiện:</strong>{' '}
              {formatPersonWithDegree(leader.academicDegree, leader.fullName)}
              {leader.code ? ` (${leader.code})` : ''}
              {leader.studentClass ? ` – Lớp ${leader.studentClass}` : ''}
            </p>
            {otherMembers.length > 0 && (
              <p>
                <strong>Thành viên tham gia:</strong>{' '}
                {otherMembers.map((m) => m.fullName).join(', ')}
              </p>
            )}
            {supervisors.length > 0 && (
              <p>
                <strong>Giảng viên hướng dẫn:</strong>{' '}
                {supervisors
                  .map((s) => formatPersonWithDegree(s.academicDegree, s.fullName))
                  .join(', ')}
              </p>
            )}
            <p>
              <strong>Đơn vị quản lý:</strong> {unitName}
            </p>
            <p>
              <strong>Kết quả Hội đồng nghiệm thu:</strong> Điểm trung bình{' '}
              <strong>{council.averageScore ?? '—'}/100</strong> – Xếp loại:{' '}
              <strong className="text-emerald-700">{gradeText}</strong>
              {awardLine ? ` · Giải thưởng: ${awardLine}` : ''}
            </p>
          </div>

          {docType === 'minutes' && (council.members || []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border border-slate-300">
                <thead className="bg-indigo-50 text-slate-900">
                  <tr>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Thành viên HĐ</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Vai trò</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-center">Điểm chấm</th>
                    <th className="border border-slate-300 px-2 py-1.5 text-left">Nhận xét</th>
                  </tr>
                </thead>
                <tbody>
                  {council.members.map((cm, idx) => (
                    <tr key={idx}>
                      <td className="border border-slate-300 px-2 py-1.5 font-semibold">
                        {formatPersonWithDegree(cm.academicDegree, cm.fullName)}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {COUNCIL_ROLE_TEXT[cm.role] || cm.role}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                        {cm.score ?? '—'}
                      </td>
                      <td className="border border-slate-300 px-2 py-1.5">
                        {cm.comment || 'Đồng ý nghiệm thu'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className="p-1.5 rounded-lg border border-slate-300 bg-white shrink-0"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <p className="font-bold text-slate-900 inline-flex items-center gap-1">
                  <QrCode className="w-3.5 h-3.5 text-[#3447A5]" />
                  <span>Mã QR Xác thực Hồ sơ KHCN VHB</span>
                </p>
                <p>Quét bằng Camera điện thoại để đối chiếu mã đề tài &amp; quyết định</p>
                <p className="font-mono text-[10.5px] text-slate-500">{record.code}</p>
              </div>
            </div>

            <div className="text-center text-xs pr-4">
              <p className="font-bold uppercase text-slate-900">
                {docType === 'minutes' ? 'Chủ tịch Hội đồng' : 'Hiệu trưởng'}
              </p>
              <p className="italic text-[11px] text-slate-500">(Ký tên &amp; đóng dấu)</p>
            </div>
          </div>
        </div>
        )}
      </div>
    </Modal>
  );
}
