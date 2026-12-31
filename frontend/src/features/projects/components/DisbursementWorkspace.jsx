import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Mail,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  CurrencyInput,
  DataTable,
  Input,
  Modal,
  Pagination,
  SearchFilterBar,
  Select,
  Spinner,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatCurrencyVND, formatDateTimeVN } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { systemOverviewApi } from '../../dashboard/api/system.api.js';
import { disbursementsApi } from '../api/disbursements.api.js';
import {
  checkUserParticipatesInProject,
  DISBURSEMENT_SORT_OPTIONS,
  DISBURSEMENT_STATUS_META,
  DISBURSEMENT_STATUS_OPTIONS,
  INSTALLMENT_PRESETS,
  PAYMENT_METHOD_OPTIONS,
  PROJECT_PAYMENT_STATUS_META,
} from '../lib/disbursementMeta.js';

/**
 * 1. Ô hiển thị Kinh phí duyệt + Đã chi trả + Thanh tiến độ % + Trạng thái giải ngân ngay trên Bảng Đề tài (M04 & M05).
 */
export function ProjectPaymentProgressCell({ row }) {
  if (row.budget === null || row.budget === undefined) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  const budget = Math.max(0, Number(row.budget) || 0);
  const disbursed = Math.max(0, Number(row.disbursedAmount) || 0);
  const pct = budget > 0 ? Math.min(100, Math.round((disbursed / budget) * 100)) : 0;
  const statusKey =
    row.paymentStatus || (budget <= 0 ? 'khong_kinh_phi' : disbursed > 0 ? 'dang_giai_ngan' : 'chua_chi');
  const meta = PROJECT_PAYMENT_STATUS_META[statusKey] || PROJECT_PAYMENT_STATUS_META.chua_chi;

  if (budget <= 0) {
    return (
      <div className="text-right space-y-1">
        <span className="text-xs text-muted-foreground">0 ₫</span>
        <div>
          <Badge variant="neutral">Không cấp KP</Badge>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-w-[124px] max-w-[168px] ml-auto text-right space-y-1">
      <div className="tabular-nums leading-tight">
        <span className="text-xs font-bold text-heading whitespace-nowrap block">
          {formatCurrencyVND(disbursed)}
        </span>
        <span className="text-[10.5px] text-muted-foreground whitespace-nowrap block">
          / {formatCurrencyVND(budget)}
        </span>
      </div>

      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden flex justify-start">
        <div
          style={{ width: `${pct}%` }}
          className={`h-full rounded-full transition-all duration-300 ${
            statusKey === 'da_chi_du'
              ? 'bg-emerald-500'
              : statusKey === 'cho_xac_nhan'
                ? 'bg-amber-500'
                : 'bg-primary'
          }`}
        />
      </div>

      <div className="flex items-center justify-end gap-1 whitespace-nowrap">
        <span className="text-[10px] font-bold text-primary tabular-nums">{pct}%</span>
        <Badge variant={meta.variant} className="text-[10px] px-1.5 py-0">
          {meta.label}
        </Badge>
      </div>
    </div>
  );
}

/**
 * 2. Khu vực Quản lý Duyệt chi phí & Giải ngân theo Đợt (Xác nhận 2 phía) bên trong Drawer Chi tiết Đề tài (M04 & M05).
 */
export function ProjectDisbursementPanel({
  refModule = 'M04',
  project,
  onProjectSynced,
}) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canWrite = useAuthStore((s) => s.canWriteRecords()); // admin & staff
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const isParticipant = useMemo(
    () => checkUserParticipatesInProject(project, user),
    [project, user]
  );

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  // Modal Tạo đợt đề xuất chi trả mới
  const [createOpen, setCreateOpen] = useState(false);
  const [installmentNo, setInstallmentNo] = useState(1);
  const [installmentLabel, setInstallmentLabel] = useState('Đợt 1 – Tạm ứng mở đề tài (20%)');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('chuyen_khoan');
  const [voucherNo, setVoucherNo] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [proposalNote, setProposalNote] = useState('');
  const [dispatchImmediately, setDispatchImmediately] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Modal Phía 1: Xác nhận Đã chuyển tiền / Giải ngân
  const [disburseTarget, setDisburseTarget] = useState(null);
  const [disburseVoucher, setDisburseVoucher] = useState('');
  const [disburseMethod, setDisburseMethod] = useState('chuyen_khoan');
  const [disburseEvidenceUrl, setDisburseEvidenceUrl] = useState('');

  // Modal Phía 2: Giảng viên / Sinh viên Xác nhận Đã nhận tiền
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [issueMode, setIssueMode] = useState(false);
  const [issueNote, setIssueNote] = useState('');

  // Modal Từ chối & Xóa mềm
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const listQuery = useQuery({
    queryKey: ['disbursements', refModule, project?._id, { page, limit }],
    enabled: Boolean(project?._id),
    queryFn: () =>
      disbursementsApi.list({
        refModule,
        projectId: project._id,
        page,
        limit,
        sortBy: 'installment_asc',
      }),
  });

  const rows = listQuery.data?.data || [];
  const totalRows = listQuery.data?.meta?.total || 0;
  const overview = listQuery.data?.meta?.overview || {};

  const budget = Math.max(0, Number(project?.budget) || 0);
  const paidTotal = (overview.choXacNhanAmount || 0) + (overview.daChiTraAmount || 0);
  const confirmedBothSides = overview.daChiTraAmount || 0;
  const waitingApprovalOrPay = (overview.choDuyetAmount || 0) + (overview.daDuyetAmount || 0);
  const remainingUnpaid = Math.max(0, budget - paidTotal);
  const remainingAvailableToPropose = Math.max(0, budget - paidTotal - waitingApprovalOrPay);
  const paidPct = budget > 0 ? Math.min(100, Math.round((paidTotal / budget) * 1000) / 10) : 0;

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['disbursements'] });
    queryClient.invalidateQueries({
      queryKey: [refModule === 'M05' ? 'student-projects' : 'projects'],
    });
    queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    onProjectSynced?.();
  };

  const openCreateModal = () => {
    if (budget <= 0) {
      toast.warning(
        'Đề tài này chưa có Kinh phí duyệt (0 VNĐ). Vui lòng bấm "Chỉnh sửa" đề tài để nhập Kinh phí duyệt trước.'
      );
      return;
    }
    if (remainingAvailableToPropose <= 0) {
      toast.warning(
        '100% kinh phí của đề tài đã được giải ngân hoặc đang có đơn chờ duyệt, không còn hạn mức dư để tạo thêm đợt mới.'
      );
      return;
    }

    const activeInstallments = rows.filter((r) => r.status !== 'tu_choi').length;
    const nextNo = activeInstallments + 1;
    const defaultPct = nextNo === 1 ? 20 : nextNo === 2 ? 30 : 50;
    const suggestedAmt = Math.min(
      remainingAvailableToPropose,
      Math.round((budget * defaultPct) / 100)
    );
    const actualPct = budget > 0 ? Math.round((suggestedAmt / budget) * 100) : 0;

    setInstallmentNo(nextNo);
    setInstallmentLabel(
      nextNo === 1
        ? `Đợt 1 – Giải ngân mở đề tài (${actualPct}%)`
        : nextNo === 2
          ? `Đợt 2 – Kinh phí triển khai giữa kỳ (${actualPct}%)`
          : `Đợt ${nextNo} – Quyết toán kinh phí đề tài (${actualPct}%)`
    );
    setAmount(String(suggestedAmt));
    setPaymentMethod('chuyen_khoan');
    setVoucherNo('');
    setEvidenceUrl('');
    setProposalNote(
      canWrite
        ? `Phòng QLKH&XB đề xuất giải ngân Đợt ${nextNo} (${actualPct}% kinh phí duyệt) cho nhóm thực hiện đề tài ${project.code}.`
        : `Chủ nhiệm đề tài đề nghị giải ngân Đợt ${nextNo} (${actualPct}% kinh phí duyệt).`
    );
    setDispatchImmediately(canWrite);
    setCreateOpen(true);
  };

  const applyPercentagePreset = (pct) => {
    if (budget <= 0) return;
    const rawTarget = pct === 'REMAINING' ? remainingAvailableToPropose : Math.round((budget * pct) / 100);
    if (rawTarget > remainingAvailableToPropose) {
      toast.warning(
        `Mức ${pct}% (${formatCurrencyVND(rawTarget)}) vượt quá hạn mức còn lại (${formatCurrencyVND(remainingAvailableToPropose)}). Hệ thống đã tự điền mức tối đa còn lại.`
      );
    }
    const clamped = Math.min(remainingAvailableToPropose, Math.max(0, rawTarget));
    const displayPct = Math.round((clamped / budget) * 1000) / 10;
    setAmount(String(clamped));
    setInstallmentLabel((prev) => {
      const base = prev.replace(/\s*\([\d.,]+%\)\s*$/, '').trim();
      return `${base} (${displayPct}%)`;
    });
  };

  const handleCreateSubmit = async (e) => {
    e?.preventDefault();
    const numAmt = Number(amount || 0);
    if (!installmentLabel.trim()) {
      toast.warning('Vui lòng nhập tên đợt chi trả (VD: Đợt 1 – Tạm ứng 20%).');
      return;
    }
    if (numAmt <= 0) {
      toast.warning('Vui lòng nhập số tiền chi trả lớn hơn 0 VNĐ.');
      return;
    }
    if (numAmt > remainingAvailableToPropose) {
      toast.warning(
        `Số tiền nhập (${formatCurrencyVND(numAmt)}) vượt hạn mức kinh phí còn lại của đề tài (${formatCurrencyVND(remainingAvailableToPropose)}).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await disbursementsApi.create({
        refModule,
        projectId: project._id,
        installmentNo: Number(installmentNo) || 1,
        installmentLabel: installmentLabel.trim(),
        amount: numAmt,
        paymentMethod,
        voucherNo: voucherNo.trim(),
        evidenceUrl: evidenceUrl.trim(),
        proposalNote: proposalNote.trim(),
        dispatchImmediately: canWrite && dispatchImmediately,
      });
      toast.success(res.message);
      setCreateOpen(false);
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (item) => {
    setActionLoading(true);
    try {
      const res = await disbursementsApi.approve(item._id);
      toast.success(res.message);
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDisburseConfirm = async (e) => {
    e?.preventDefault();
    if (!disburseTarget) return;
    setActionLoading(true);
    try {
      const res = await disbursementsApi.disburse(disburseTarget._id, {
        paymentMethod: disburseMethod,
        voucherNo: disburseVoucher.trim(),
        evidenceUrl: disburseEvidenceUrl.trim(),
      });
      toast.success(res.message);
      setDisburseTarget(null);
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRecipientConfirm = async (e) => {
    e?.preventDefault();
    if (!confirmTarget) return;

    if (issueMode) {
      if (issueNote.trim().length < 5) {
        toast.warning('Vui lòng mô tả cụ thể lý do chưa nhận được hoặc chênh lệch số tiền.');
        return;
      }
      setActionLoading(true);
      try {
        const res = await disbursementsApi.reportIssue(confirmTarget._id, {
          issueNote: issueNote.trim(),
        });
        toast.warning(res.message);
        setConfirmTarget(null);
        invalidateAll();
      } catch (err) {
        toast.error(err.message);
      } finally {
        setActionLoading(false);
      }
      return;
    }

    const numConfirm = Number(confirmAmount || 0);
    if (numConfirm !== Number(confirmTarget.amount)) {
      toast.warning(
        `Số tiền bạn nhập (${formatCurrencyVND(numConfirm)}) khác với số tiền trên phiếu giải ngân (${formatCurrencyVND(confirmTarget.amount)}). Nếu nhận thiếu, hãy chọn "Báo chưa nhận đủ / Sai lệch".`
      );
      return;
    }

    setActionLoading(true);
    try {
      const res = await disbursementsApi.confirmReceipt(confirmTarget._id, {
        confirmedAmount: numConfirm,
        recipientNote: confirmNote.trim(),
      });
      toast.success(res.message);
      setConfirmTarget(null);
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectConfirm = async (e) => {
    e?.preventDefault();
    if (!rejectTarget) return;
    if (rejectReason.trim().length < 4) {
      toast.warning('Vui lòng nhập lý do từ chối hoặc nội dung yêu cầu bổ sung.');
      return;
    }
    setActionLoading(true);
    try {
      const res = await disbursementsApi.reject(rejectTarget._id, {
        rejectionReason: rejectReason.trim(),
      });
      toast.warning(res.message);
      setRejectTarget(null);
      setRejectReason('');
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      const res = await disbursementsApi.softDelete(deleteTarget._id);
      toast.success(res.message);
      setDeleteTarget(null);
      invalidateAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const liveInputAmount = Number(amount || 0);
  const livePct = budget > 0 ? Math.round((liveInputAmount / budget) * 1000) / 10 : 0;

  return (
    <div className="space-y-4">
      {/* Tổng quan Ngân sách & Tiến độ Giải ngân của Đề tài */}
      <div className="p-4 rounded-2xl border border-border bg-surface-subtle space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Tổng hợp Kinh phí &amp; Tiến độ Giải ngân 2 phía
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Mọi đợt chi trả được đối chiếu xác nhận giữa Phòng QLKH&amp;XB và Chủ nhiệm đề tài.
            </p>
          </div>

          {(canWrite || isParticipant) && !project?.deletedAt && (
            <Button size="sm" leftIcon={Plus} onClick={openCreateModal}>
              {canWrite ? 'Tạo đợt chi trả / Giải ngân' : 'Gửi đơn đề nghị giải ngân'}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[11px] text-muted-foreground">Tổng kinh phí duyệt</p>
            <p className="text-sm font-extrabold text-heading tabular-nums mt-0.5">
              {formatCurrencyVND(budget)}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[11px] text-muted-foreground">Đã giải ngân ({paidPct}%)</p>
            <p className="text-sm font-extrabold text-primary tabular-nums mt-0.5">
              {formatCurrencyVND(paidTotal)}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[11px] text-muted-foreground">Đã xác nhận 2 phía</p>
            <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
              {formatCurrencyVND(confirmedBothSides)}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-card border border-border">
            <p className="text-[11px] text-muted-foreground">Còn lại chưa chi</p>
            <p className="text-sm font-extrabold text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
              {formatCurrencyVND(remainingUnpaid)}
            </p>
          </div>
        </div>

        {/* Thanh tiến độ trực quan */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-heading">
              Tiến độ chi trả: {paidPct}% ({rows.filter((r) => r.status !== 'tu_choi').length} đợt)
            </span>
            {waitingApprovalOrPay > 0 && (
              <span className="font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                Đang trình duyệt / chờ chi: {formatCurrencyVND(waitingApprovalOrPay)}
              </span>
            )}
          </div>
          <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden flex">
            <div
              style={{
                width: `${budget > 0 ? Math.min(100, (confirmedBothSides / budget) * 100) : 0}%`,
              }}
              title="Đã xác nhận đủ 2 phía"
              className="h-full bg-emerald-500 transition-all duration-300"
            />
            <div
              style={{
                width: `${
                  budget > 0
                    ? Math.min(100, ((overview.choXacNhanAmount || 0) / budget) * 100)
                    : 0
                }%`,
              }}
              title="Đã giải ngân – Chờ GV/SV xác nhận"
              className="h-full bg-amber-500 transition-all duration-300"
            />
            <div
              style={{
                width: `${budget > 0 ? Math.min(100, (waitingApprovalOrPay / budget) * 100) : 0}%`,
              }}
              title="Đang chờ duyệt / chờ chuyển tiền"
              className="h-full bg-primary/45 transition-all duration-300"
            />
          </div>
        </div>
      </div>

      {/* Danh sách từng Đơn / Đợt chi trả của đề tài */}
      {listQuery.isLoading ? (
        <div className="py-8 flex justify-center text-primary">
          <Spinner />
        </div>
      ) : rows.length === 0 ? (
        <div className="p-7 rounded-2xl border border-dashed border-border bg-card text-center space-y-2">
          <Wallet className="w-8 h-8 text-primary mx-auto opacity-80" />
          <p className="text-xs font-bold text-heading">
            Chưa có đợt giải ngân / đơn đề nghị chi phí nào cho đề tài này
          </p>
          <p className="text-[11.5px] text-muted-foreground max-w-md mx-auto">
            Chuyên viên QLKH&amp;XB có thể lập đề xuất giải ngân theo đợt (VD: Đợt 1 – 20%) để Giảng
            viên / Sinh viên xác nhận nhận kinh phí trực tiếp trên hệ thống.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((item) => {
            const st = DISBURSEMENT_STATUS_META[item.status] || DISBURSEMENT_STATUS_META.cho_duyet;
            const canConfirmReceipt =
              item.status === 'cho_xac_nhan' && (isParticipant || isAdmin);

            return (
              <div
                key={item._id}
                className={`rounded-2xl border p-4 bg-card space-y-3 transition-all ${
                  item.status === 'cho_xac_nhan'
                    ? 'border-amber-300 dark:border-amber-500/40 shadow-xs'
                    : 'border-border'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {item.requestCode}
                      </span>
                      <Badge variant={st.variant}>{st.label}</Badge>
                      <Badge variant="neutral" className="tabular-nums">
                        {item.percentOfBudget}% kinh phí
                      </Badge>
                    </div>
                    <h5 className="text-[13.5px] font-bold text-heading">
                      {item.installmentLabel}
                    </h5>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-base font-extrabold text-primary tabular-nums">
                      {formatCurrencyVND(item.amount)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {item.paymentMethod === 'tien_mat' ? 'Tiền mặt' : 'Chuyển khoản'}
                      {item.voucherNo ? ` · Chứng từ: ${item.voucherNo}` : ''}
                    </p>
                  </div>
                </div>

                {item.proposalNote && (
                  <p className="text-xs text-muted-foreground bg-surface-subtle rounded-xl px-3 py-2 border border-border/70">
                    <strong className="text-heading">Nội dung đề xuất:</strong> {item.proposalNote}
                  </p>
                )}

                {/* Khung Đối chiếu Xác nhận 2 Phía (QLKH&XB <-> Giảng viên / Sinh viên) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {/* Phía 1: Nhà trường / Phòng QLKH&XB */}
                  <div className="p-2.5 rounded-xl border border-border bg-surface-subtle space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-heading inline-flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-primary" />
                        <span>Phía 1: Phòng QLKH&amp;XB</span>
                      </span>
                      {item.staffDisbursedAt ? (
                        <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                          <Check className="w-3 h-3" /> Đã giải ngân
                        </span>
                      ) : item.approvedAt ? (
                        <span className="text-[10.5px] font-bold text-primary">Đã duyệt đơn</span>
                      ) : (
                        <span className="text-[10.5px] text-amber-700 dark:text-amber-300 font-semibold">
                          Chờ phê duyệt
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Đề xuất bởi: <strong className="text-foreground">{item.proposedByName || '—'}</strong>
                    </p>
                    {item.staffDisbursedAt && (
                      <p className="text-[11px] text-muted-foreground">
                        Xuất chi: <strong className="text-foreground">{item.staffDisbursedByName}</strong> ·{' '}
                        {formatDateTimeVN(item.staffDisbursedAt)}
                      </p>
                    )}
                  </div>

                  {/* Phía 2: Chủ nhiệm đề tài (Giảng viên / Sinh viên) */}
                  <div
                    className={`p-2.5 rounded-xl border space-y-1 ${
                      item.status === 'da_chi_tra'
                        ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-400/25 dark:bg-emerald-500/12'
                        : item.status === 'cho_xac_nhan'
                          ? 'border-amber-300 bg-amber-50/60 dark:border-amber-400/25 dark:bg-amber-500/12'
                          : 'border-border bg-surface-subtle'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-heading inline-flex items-center gap-1.5">
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Phía 2: Người nhận ({refModule === 'M05' ? 'SV' : 'GV'})</span>
                      </span>
                      {item.status === 'da_chi_tra' ? (
                        <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Đã xác nhận nhận đủ
                        </span>
                      ) : item.status === 'cho_xac_nhan' ? (
                        <span className="text-[10.5px] font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Chờ xác nhận
                        </span>
                      ) : (
                        <span className="text-[10.5px] text-muted-foreground">Chờ giải ngân</span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Người nhận: <strong className="text-foreground">{item.recipientName}</strong>
                    </p>
                    {item.recipientConfirmedAt && (
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-200 font-medium">
                        Thực nhận:{' '}
                        <strong>{formatCurrencyVND(item.recipientConfirmedAmount)}</strong> ·{' '}
                        {formatDateTimeVN(item.recipientConfirmedAt)}
                      </p>
                    )}
                    {item.recipientNote && (
                      <p className="text-[11px] text-muted-foreground italic">
                        “{item.recipientNote}”
                      </p>
                    )}
                  </div>
                </div>

                {item.hasRecipientIssue && item.recipientIssueNote && (
                  <Alert variant="warning" title="Phản hồi từ Người nhận kinh phí">
                    {item.recipientIssueNote}
                  </Alert>
                )}

                {item.status === 'tu_choi' && item.rejectionReason && (
                  <Alert variant="error" title="Lý do từ chối / yêu cầu bổ sung">
                    {item.rejectionReason}
                  </Alert>
                )}

                {/* Hàng nút thao tác theo đúng vai trò & bước quy trình */}
                <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    {item.evidenceUrl && (
                      <a
                        href={item.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Xem chứng từ / UNC đính kèm</span>
                      </a>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canWrite && item.status === 'cho_duyet' && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          leftIcon={Check}
                          loading={actionLoading}
                          onClick={() => handleApprove(item)}
                        >
                          Duyệt đơn
                        </Button>
                        <Button
                          size="sm"
                          leftIcon={Send}
                          onClick={() => {
                            setDisburseTarget(item);
                            setDisburseMethod(item.paymentMethod || 'chuyen_khoan');
                            setDisburseVoucher(item.voucherNo || '');
                            setDisburseEvidenceUrl(item.evidenceUrl || '');
                          }}
                        >
                          Duyệt &amp; Báo đã chuyển tiền
                        </Button>
                      </>
                    )}

                    {canWrite && item.status === 'da_duyet' && (
                      <Button
                        size="sm"
                        leftIcon={Banknote}
                        onClick={() => {
                          setDisburseTarget(item);
                          setDisburseMethod(item.paymentMethod || 'chuyen_khoan');
                          setDisburseVoucher(item.voucherNo || '');
                          setDisburseEvidenceUrl(item.evidenceUrl || '');
                        }}
                      >
                        Xác nhận Đã chuyển tiền (Phía 1)
                      </Button>
                    )}

                    {canConfirmReceipt && (
                      <Button
                        size="sm"
                        leftIcon={CheckCircle2}
                        onClick={() => {
                          setConfirmTarget(item);
                          setConfirmAmount(String(item.amount));
                          setConfirmNote(
                            `Đã nhận đủ ${formatCurrencyVND(item.amount)} (${item.installmentLabel}).`
                          );
                          setIssueMode(false);
                          setIssueNote('');
                        }}
                      >
                        {isParticipant
                          ? 'Xác nhận Đã nhận tiền (Phía 2)'
                          : 'Đối soát Xác nhận nhận tiền'}
                      </Button>
                    )}

                    {canWrite && !['da_chi_tra', 'tu_choi'].includes(item.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={XCircle}
                        onClick={() => {
                          setRejectTarget(item);
                          setRejectReason('');
                        }}
                      >
                        Từ chối
                      </Button>
                    )}

                    {canWrite && (item.status !== 'da_chi_tra' || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="Xóa mềm đợt chi phí"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {totalRows > limit && (
            <div className="rounded-xl border border-border overflow-hidden bg-card">
              <Pagination
                compact
                page={page}
                limit={limit}
                total={totalRows}
                onPageChange={setPage}
                onLimitChange={setLimit}
              />
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: LẬP ĐƠN / ĐỀ XUẤT ĐỢT CHI TRẢ MỚI (CÓ TÍNH NHANH % -> VNĐ) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="lg"
        title={`Lập đợt chi trả / giải ngân – ${project?.code}`}
        description={`Tổng kinh phí duyệt: ${formatCurrencyVND(budget)} · Hạn mức còn được lập đơn: ${formatCurrencyVND(remainingAvailableToPropose)}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" leftIcon={Send} loading={submitting} onClick={handleCreateSubmit}>
              {canWrite && dispatchImmediately
                ? 'Phát hành & Chờ GV/SV xác nhận'
                : 'Lưu đơn đề xuất chi trả'}
            </Button>
          </>
        }
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {/* Dải nút chọn nhanh Đợt & Tỷ lệ % (VD: Đợt 1 - 20%) */}
          <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-heading">
                Chọn nhanh tỷ lệ giải ngân trên Tổng kinh phí ({formatCurrencyVND(budget)}):
              </span>
              <span className="font-semibold text-primary tabular-nums">
                Đang chọn: {livePct}% ({formatCurrencyVND(liveInputAmount)})
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[15, 20, 30, 40, 50].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyPercentagePreset(pct)}
                  className="px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-accent-soft hover:border-primary/45 text-xs font-bold text-heading transition-colors cursor-pointer tabular-nums"
                >
                  {pct}% ({formatCurrencyVND(Math.round((budget * pct) / 100))})
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyPercentagePreset('REMAINING')}
                className="px-3 py-1.5 rounded-xl border border-primary/35 bg-accent-soft hover:bg-primary hover:text-white text-xs font-bold text-primary transition-colors cursor-pointer tabular-nums"
              >
                Tất toán phần còn lại ({formatCurrencyVND(remainingAvailableToPropose)})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-3">
              <Select
                label="Đợt thanh toán"
                value={String(installmentNo)}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setInstallmentNo(n);
                  const preset = INSTALLMENT_PRESETS.find((p) => p.no === n);
                  if (preset) {
                    setInstallmentLabel(`${preset.label} (${livePct || preset.pct}%)`);
                  }
                }}
                options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `Đợt ${n}` }))}
              />
            </div>
            <div className="sm:col-span-9">
              <Input
                label="Tên đợt đề xuất chi trả"
                required
                value={installmentLabel}
                onChange={(e) => setInstallmentLabel(e.target.value)}
                placeholder="VD: Đợt 1 – Giải ngân mở đề tài (20%)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <CurrencyInput
              label="Số tiền chi trả đợt này (VNĐ)"
              required
              value={amount}
              onValueChange={setAmount}
              helperText={`Tương đương ${livePct}% tổng kinh phí duyệt · Tối đa còn lại: ${formatCurrencyVND(remainingAvailableToPropose)}`}
            />
            <Select
              label="Hình thức thanh toán"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              options={PAYMENT_METHOD_OPTIONS}
            />
          </div>

          {canWrite && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Số chứng từ / Ủy nhiệm chi (nếu đã có)"
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                placeholder="VD: UNC-VHB-2026-205"
              />
              <Input
                label="Link minh chứng UNC / Đề nghị (Drive / Cloud)"
                value={evidenceUrl}
                onChange={(e) => setEvidenceUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
              />
            </div>
          )}

          <Textarea
            label="Nội dung đề xuất / Ghi chú gửi người nhận"
            rows={2}
            value={proposalNote}
            onChange={(e) => setProposalNote(e.target.value)}
            placeholder="Nhập nội dung căn cứ giải ngân đợt này để Chủ nhiệm đề tài đối chiếu xác nhận..."
          />

          {canWrite && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-accent-soft/70 border border-primary/25 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={dispatchImmediately}
                onChange={(e) => setDispatchImmediately(e.target.checked)}
                className="mt-0.5 rounded border-border text-primary"
              />
              <div>
                <span className="font-bold text-heading block">
                  Duyệt &amp; Báo đã giải ngân ngay (Chuyển thẳng sang Chờ GV/SV xác nhận Phía 2)
                </span>
                <span className="text-muted-foreground">
                  Bỏ chọn nếu bạn muốn lưu ở trạng thái “Chờ duyệt chi” để lãnh đạo phê duyệt trước
                  khi chuyển khoản.
                </span>
              </div>
            </label>
          )}
        </form>
      </Modal>

      {/* MODAL 2: PHÍA 1 XÁC NHẬN ĐÃ CHUYỂN TIỀN / GIẢI NGÂN */}
      <Modal
        open={Boolean(disburseTarget)}
        onClose={() => setDisburseTarget(null)}
        size="md"
        title="Xác nhận Đã giải ngân / Chuyển tiền (Phía 1)"
        description={
          disburseTarget
            ? `${disburseTarget.requestCode} · ${disburseTarget.installmentLabel} · ${formatCurrencyVND(disburseTarget.amount)}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDisburseTarget(null)}>
              Hủy
            </Button>
            <Button
              size="sm"
              leftIcon={CheckCircle2}
              loading={actionLoading}
              onClick={handleDisburseConfirm}
            >
              Xác nhận Đã chuyển tiền
            </Button>
          </>
        }
      >
        <form onSubmit={handleDisburseConfirm} className="space-y-3.5">
          <Alert variant="info">
            Sau khi xác nhận, hệ thống sẽ thông báo để{' '}
            <strong>{disburseTarget?.recipientName}</strong> lên xác nhận đã nhận đủ{' '}
            <strong>{formatCurrencyVND(disburseTarget?.amount || 0)}</strong> (Xác nhận Phía 2).
          </Alert>
          <Select
            label="Hình thức chi trả"
            value={disburseMethod}
            onChange={(e) => setDisburseMethod(e.target.value)}
            options={PAYMENT_METHOD_OPTIONS}
          />
          <Input
            label="Mã chứng từ / Số Ủy nhiệm chi"
            value={disburseVoucher}
            onChange={(e) => setDisburseVoucher(e.target.value)}
            placeholder="VD: UNC-VHB-2026-210"
          />
          <Input
            label="Đường dẫn chứng từ Cloud (Tùy chọn)"
            value={disburseEvidenceUrl}
            onChange={(e) => setDisburseEvidenceUrl(e.target.value)}
            placeholder="https://drive.google.com/..."
          />
        </form>
      </Modal>

      {/* MODAL 3: PHÍA 2 (GIẢNG VIÊN / SINH VIÊN) XÁC NHẬN ĐÃ NHẬN TIỀN */}
      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        size="md"
        title="Xác nhận Đã nhận kinh phí đề tài (Xác nhận Phía 2)"
        description={
          confirmTarget
            ? `${confirmTarget.projectCode} · ${confirmTarget.installmentLabel}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setConfirmTarget(null)}>
              Đóng
            </Button>
            <Button
              size="sm"
              variant={issueMode ? 'danger' : 'primary'}
              leftIcon={issueMode ? AlertTriangle : CheckCheck}
              loading={actionLoading}
              onClick={handleRecipientConfirm}
            >
              {issueMode ? 'Gửi phản hồi sai lệch' : 'Xác nhận Đã nhận đủ tiền'}
            </Button>
          </>
        }
      >
        {confirmTarget && (
          <form onSubmit={handleRecipientConfirm} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1 text-xs">
              <p className="text-muted-foreground">Số tiền Phòng QLKH&amp;XB đã đề xuất &amp; báo giải ngân:</p>
              <p className="text-xl font-extrabold text-primary tabular-nums">
                {formatCurrencyVND(confirmTarget.amount)}{' '}
                <span className="text-xs font-semibold text-muted-foreground">
                  ({confirmTarget.percentOfBudget}% kinh phí đề tài)
                </span>
              </p>
              {confirmTarget.proposalNote && (
                <p className="text-muted-foreground pt-1">{confirmTarget.proposalNote}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-muted">
              <button
                type="button"
                onClick={() => setIssueMode(false)}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  !issueMode ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Đã nhận đúng &amp; đủ tiền
              </button>
              <button
                type="button"
                onClick={() => setIssueMode(true)}
                className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  issueMode ? 'bg-card text-rose-600 dark:text-rose-400 shadow-xs' : 'text-muted-foreground'
                }`}
              >
                Chưa nhận được / Sai lệch
              </button>
            </div>

            {!issueMode ? (
              <>
                <CurrencyInput
                  label="Số tiền thực tế bạn đã nhận (VNĐ)"
                  required
                  value={confirmAmount}
                  onValueChange={setConfirmAmount}
                />
                <Textarea
                  label="Ghi chú xác nhận của người nhận"
                  rows={2}
                  value={confirmNote}
                  onChange={(e) => setConfirmNote(e.target.value)}
                  placeholder="VD: Đã nhận đủ kinh phí đợt 1 qua tài khoản ngân hàng..."
                />
              </>
            ) : (
              <Textarea
                label="Mô tả lý do chưa nhận được hoặc chênh lệch số tiền *"
                rows={3}
                required
                value={issueNote}
                onChange={(e) => setIssueNote(e.target.value)}
                placeholder="VD: Tài khoản chưa ghi nhận giao dịch hoặc số tiền thực nhận chênh lệch..."
              />
            )}
          </form>
        )}
      </Modal>

      {/* MODAL 4: TỪ CHỐI ĐƠN */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        size="sm"
        title="Từ chối / Yêu cầu bổ sung đơn chi phí"
        description={rejectTarget ? `${rejectTarget.requestCode} · ${formatCurrencyVND(rejectTarget.amount)}` : ''}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRejectTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={actionLoading}
              onClick={handleRejectConfirm}
            >
              Xác nhận Từ chối
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do từ chối / Nội dung cần bổ sung *"
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="VD: Đề nghị bổ sung báo cáo tiến độ giai đoạn 1 trước khi giải ngân..."
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        loading={actionLoading}
        title="Xóa mềm đơn chi phí"
        description={`Đánh dấu xóa đơn "${deleteTarget?.requestCode}" (${formatCurrencyVND(deleteTarget?.amount || 0)}) và hoàn lại hạn mức dự toán cho đề tài?`}
        confirmText="Xóa mềm đơn"
      />
    </div>
  );
}

/**
 * 3. Bảng Quản lý Tập trung Toàn bộ Đơn Duyệt Chi & Giải ngân (Tab "Đơn duyệt chi & Giải ngân" trên M04 & M05).
 */
export function DisbursementRequestsTabView({
  refModule = 'M04',
  allowModuleFilter = false,
  unitOptions = [],
  onOpenProjectById,
}) {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const isFacultyLeader = useAuthStore((s) => s.isFacultyLeader());

  const [keyword, setKeyword] = useState('');
  const debouncedKw = useDebounce(keyword, 500);
  const [moduleFilter, setModuleFilter] = useState(() =>
    allowModuleFilter && isFacultyLeader ? 'ALL' : refModule
  );
  const effectiveRefModule = allowModuleFilter
    ? moduleFilter === 'ALL'
      ? undefined
      : moduleFilter
    : refModule;
  const [statusFilter, setStatusFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [sendingReminderEmail, setSendingReminderEmail] = useState(false);

  const handleSendDisbursementEmailReminders = async () => {
    setSendingReminderEmail(true);
    try {
      const res = await systemOverviewApi.sendDisbursementReminders();
      toast.success(
        res?.message || 'Đã gửi email nhắc xác nhận giải ngân 2 phía.',
        'Nhắc xác nhận Kinh phí (SMTP)'
      );
    } catch (err) {
      toast.error(err.message || 'Không thể gửi email nhắc xác nhận kinh phí.');
    } finally {
      setSendingReminderEmail(false);
    }
  };
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [confirmItem, setConfirmItem] = useState(null);
  const [confirmAmount, setConfirmAmount] = useState('');
  const [confirmNote, setConfirmNote] = useState('');
  const [disburseItem, setDisburseItem] = useState(null);
  const [disburseVoucher, setDisburseVoucher] = useState('');
  const [rejectItem, setRejectItem] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const listQuery = useQuery({
    queryKey: [
      'disbursements',
      'tab-list',
      effectiveRefModule || 'ALL',
      { page, limit, keyword: debouncedKw, status: statusFilter, unitId: unitFilter, sortBy },
    ],
    queryFn: () =>
      disbursementsApi.list({
        refModule: effectiveRefModule,
        page,
        limit,
        keyword: debouncedKw,
        status: statusFilter || undefined,
        unitId: unitFilter || undefined,
        sortBy,
      }),
  });

  const overview = listQuery.data?.meta?.overview || {};

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['disbursements'] });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
    queryClient.invalidateQueries({ queryKey: ['student-projects'] });
    queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
  };

  const quickApprove = async (row) => {
    setBusy(true);
    try {
      const res = await disbursementsApi.approve(row._id);
      toast.success(res.message);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitQuickDisburse = async (e) => {
    e?.preventDefault();
    if (!disburseItem) return;
    setBusy(true);
    try {
      const res = await disbursementsApi.disburse(disburseItem._id, {
        voucherNo: disburseVoucher.trim(),
      });
      toast.success(res.message);
      setDisburseItem(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitQuickConfirm = async (e) => {
    e?.preventDefault();
    if (!confirmItem) return;
    const amt = Number(confirmAmount || 0);
    if (amt !== Number(confirmItem.amount)) {
      toast.warning('Số tiền xác nhận phải khớp số tiền trên phiếu giải ngân.');
      return;
    }
    setBusy(true);
    try {
      const res = await disbursementsApi.confirmReceipt(confirmItem._id, {
        confirmedAmount: amt,
        recipientNote: confirmNote.trim(),
      });
      toast.success(res.message);
      setConfirmItem(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submitQuickReject = async (e) => {
    e?.preventDefault();
    if (!rejectItem) return;
    if (rejectReason.trim().length < 4) {
      toast.warning('Vui lòng nhập lý do từ chối đơn chi phí.');
      return;
    }
    setBusy(true);
    try {
      const res = await disbursementsApi.reject(rejectItem._id, {
        rejectionReason: rejectReason.trim(),
      });
      toast.warning(res.message);
      setRejectItem(null);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const canUserConfirmRow = (row) => {
    if (row.status !== 'cho_xac_nhan') return false;
    if (isAdmin) return true;
    const uid = user?.personId ? String(user.personId) : '';
    if (uid && (row.participantPersonIds || []).some((id) => String(id) === uid)) return true;
    if (uid && row.recipientPersonId && String(row.recipientPersonId) === uid) return true;
    if (user?.fullName && row.recipientName === user.fullName) return true;
    return false;
  };

  const columns = [
    {
      key: 'requestCode',
      header: 'Mã đơn / Đợt',
      render: (r) => (
        <div className="max-w-[175px] xl:max-w-[215px]">
          <span className="font-mono font-bold text-primary text-xs whitespace-nowrap block">
            {r.requestCode}
          </span>
          <p className="text-xs font-semibold text-heading mt-0.5 whitespace-normal line-clamp-2">
            {r.installmentLabel}
          </p>
        </div>
      ),
    },
    {
      key: 'projectTitle',
      header: 'Đề tài thụ hưởng',
      render: (r) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-primary whitespace-nowrap">
              {r.projectCode}
            </span>
            {r.unitCode && <Badge variant="neutral">{r.unitCode}</Badge>}
            <Badge variant={r.refModule === 'M05' ? 'info' : 'primary'}>
              {r.refModule === 'M05' ? 'Sinh viên' : 'Giảng viên'}
            </Badge>
          </div>
          <p className="text-xs font-medium text-foreground line-clamp-2 mt-0.5">
            {r.projectTitle}
          </p>
        </div>
      ),
    },
    {
      key: 'recipientName',
      header: 'Người nhận (Phía 2)',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-heading">{r.recipientName}</p>
          <p className="text-muted-foreground">{r.unitName || r.recipientRoleLabel}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Số tiền & Tỷ lệ',
      align: 'right',
      render: (r) => (
        <div className="tabular-nums">
          <p className="text-xs font-extrabold text-primary">{formatCurrencyVND(r.amount)}</p>
          <p className="text-[11px] text-muted-foreground">
            {r.percentOfBudget}% / {formatCurrencyVND(r.projectBudgetSnapshot)}
          </p>
        </div>
      ),
    },
    {
      key: 'twoWay',
      header: 'Đối chiếu 2 phía',
      align: 'center',
      render: (r) => {
        const meta = DISBURSEMENT_STATUS_META[r.status] || DISBURSEMENT_STATUS_META.cho_duyet;
        return (
          <div className="inline-flex flex-col items-center gap-1">
            <Badge variant={meta.variant}>{meta.shortLabel}</Badge>
            {r.hasRecipientIssue && (
              <span className="text-[10.5px] font-bold text-rose-600 dark:text-rose-400">Có phản hồi sai lệch</span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Thao tác nhanh',
      align: 'right',
      render: (r) => (
        <div
          className="inline-flex flex-wrap items-center justify-end gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {canWrite && r.status === 'cho_duyet' && (
            <>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => quickApprove(r)}>
                Duyệt
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRejectItem(r);
                  setRejectReason('');
                }}
              >
                Từ chối
              </Button>
            </>
          )}
          {canWrite && r.status === 'da_duyet' && (
            <Button
              size="sm"
              onClick={() => {
                setDisburseItem(r);
                setDisburseVoucher(r.voucherNo || '');
              }}
            >
              Báo đã chi (Phía 1)
            </Button>
          )}
          {canUserConfirmRow(r) && (
            <Button
              size="sm"
              onClick={() => {
                setConfirmItem(r);
                setConfirmAmount(String(r.amount));
                setConfirmNote(`Đã nhận đủ ${formatCurrencyVND(r.amount)} (${r.installmentLabel}).`);
              }}
            >
              Xác nhận đã nhận (Phía 2)
            </Button>
          )}
          <button
            type="button"
            onClick={() => onOpenProjectById?.(r.projectId, r.refModule)}
            title="Mở chi tiết đề tài"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      {/* Dải thẻ lọc nhanh theo 4 trạng thái đơn duyệt chi + Nút xuất Sổ Giải ngân Excel */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="vhb-chip-scroll">
          {[
            { val: '', label: 'Tất cả đơn' },
            {
              val: 'cho_duyet',
              label: `Chờ duyệt (${overview.choDuyetCount || 0})`,
            },
            {
              val: 'da_duyet',
              label: `Đã duyệt – Chờ chi (${overview.daDuyetCount || 0})`,
            },
            {
              val: 'cho_xac_nhan',
              label: `Chờ GV/SV xác nhận (${overview.choXacNhanCount || 0})`,
            },
            {
              val: 'da_chi_tra',
              label: `Đã chi trả 2 phía (${overview.daChiTraCount || 0} · ${formatCurrencyVND(overview.daChiTraAmount || 0)})`,
            },
          ].map((pill) => (
            <button
              key={pill.val}
              type="button"
              onClick={() => {
                setStatusFilter(pill.val);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-xl border font-semibold transition-colors cursor-pointer ${
                statusFilter === pill.val
                  ? 'bg-accent-soft border-primary text-primary'
                  : 'bg-card border-border text-muted-foreground hover:text-heading'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(canWrite || isFacultyLeader) && (overview.choXacNhanCount || 0) > 0 && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Mail}
              loading={sendingReminderEmail}
              onClick={handleSendDisbursementEmailReminders}
            >
              Nhắc Email xác nhận ({overview.choXacNhanCount})
            </Button>
          )}
          {canExport && (
            <Button
              variant="outline"
              size="sm"
              leftIcon={Download}
              onClick={() =>
                window.open(
                  disbursementsApi.buildExportUrl({
                    refModule: effectiveRefModule || '',
                    keyword: debouncedKw,
                    status: statusFilter,
                    unitId: canWrite ? unitFilter : user?.unit?._id || '',
                  }),
                  '_blank'
                )
              }
            >
              Xuất Sổ Giải ngân (.xlsx)
            </Button>
          )}
        </div>
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo mã phiếu GN, mã đề tài, tên đề tài, người nhận hoặc số chứng từ..."
        hasActiveFilters={Boolean(
          statusFilter ||
            unitFilter ||
            (allowModuleFilter && moduleFilter !== (isFacultyLeader ? 'ALL' : refModule))
        )}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={DISBURSEMENT_SORT_OPTIONS}
        onReset={() => {
          setKeyword('');
          if (allowModuleFilter) setModuleFilter(isFacultyLeader ? 'ALL' : refModule);
          setStatusFilter('');
          setUnitFilter('');
          setSortBy('newest');
          setPage(1);
        }}
        filters={[
          ...(allowModuleFilter
            ? [
                {
                  key: 'moduleScope',
                  label: 'Đối tượng đề tài',
                  placeholder: 'Tất cả đơn trong Khoa (GV & SV)',
                  value: moduleFilter === 'ALL' ? '' : moduleFilter,
                  onChange: (v) => {
                    setModuleFilter(v || 'ALL');
                    setPage(1);
                  },
                  options: [
                    { value: 'M04', label: 'Đề tài Giảng viên' },
                    { value: 'M05', label: 'Đề tài Sinh viên' },
                  ],
                },
              ]
            : []),
          {
            key: 'status',
            label: 'Trạng thái đơn chi',
            placeholder: 'Tất cả trạng thái đơn',
            value: statusFilter,
            onChange: (v) => {
              setStatusFilter(v);
              setPage(1);
            },
            options: DISBURSEMENT_STATUS_OPTIONS,
          },
          ...(canWrite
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
        data={listQuery.data?.data || []}
        loading={listQuery.isLoading}
        fetching={listQuery.isFetching}
        onRowClick={(row) => onOpenProjectById?.(row.projectId, row.refModule)}
        emptyTitle="Chưa có đơn duyệt chi / đợt giải ngân nào khớp bộ lọc"
        emptyDescription="Bấm vào một đề tài ở tab Danh sách hồ sơ để tạo đợt giải ngân mới (VD: Đợt 1 – 20%)."
        onResetFilters={() => {
          setKeyword('');
          if (allowModuleFilter) setModuleFilter(isFacultyLeader ? 'ALL' : refModule);
          setStatusFilter('');
          setUnitFilter('');
          setSortBy('newest');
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

      {/* Quick Disburse Modal */}
      <Modal
        open={Boolean(disburseItem)}
        onClose={() => setDisburseItem(null)}
        size="sm"
        title="Xác nhận Đã chuyển tiền (Phía 1)"
        description={
          disburseItem
            ? `${disburseItem.requestCode} · ${formatCurrencyVND(disburseItem.amount)}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDisburseItem(null)}>
              Hủy
            </Button>
            <Button size="sm" loading={busy} onClick={submitQuickDisburse}>
              Xác nhận Đã giải ngân
            </Button>
          </>
        }
      >
        <Input
          label="Số chứng từ / Ủy nhiệm chi"
          value={disburseVoucher}
          onChange={(e) => setDisburseVoucher(e.target.value)}
          placeholder="VD: UNC-VHB-2026-215"
        />
      </Modal>

      {/* Quick Recipient Confirm Modal */}
      <Modal
        open={Boolean(confirmItem)}
        onClose={() => setConfirmItem(null)}
        size="sm"
        title="Xác nhận Đã nhận kinh phí (Phía 2)"
        description={
          confirmItem
            ? `${confirmItem.projectCode} · ${confirmItem.installmentLabel}`
            : ''
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setConfirmItem(null)}>
              Hủy
            </Button>
            <Button size="sm" loading={busy} onClick={submitQuickConfirm}>
              Xác nhận Đã nhận đủ
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <CurrencyInput
            label="Số tiền thực nhận (VNĐ)"
            value={confirmAmount}
            onValueChange={setConfirmAmount}
          />
          <Textarea
            label="Ghi chú xác nhận"
            rows={2}
            value={confirmNote}
            onChange={(e) => setConfirmNote(e.target.value)}
          />
        </div>
      </Modal>

      {/* Quick Reject Modal */}
      <Modal
        open={Boolean(rejectItem)}
        onClose={() => setRejectItem(null)}
        size="sm"
        title="Từ chối đơn chi phí"
        description={rejectItem?.requestCode}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRejectItem(null)}>
              Hủy
            </Button>
            <Button variant="danger" size="sm" loading={busy} onClick={submitQuickReject}>
              Từ chối đơn
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do từ chối *"
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}
