import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  FileText,
  History,
  Mail,
  Megaphone,
  Monitor,
  Save,
  Send,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Input,
  Pagination,
  Select,
  Spinner,
  Textarea,
} from '../../../components/index.js';
import { ROLES, ROLE_LABELS } from '../../../config/permissions.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { formatDateTimeVN } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { systemAdminApi } from '../api/systemAdmin.api.js';

const TONE_BADGE_META = {
  indigo: { label: 'Royal Indigo · Thông tin & OTP', variant: 'indigo', dot: 'bg-[#3447A5]' },
  emerald: { label: 'Emerald · Phê duyệt & Vinh danh', variant: 'success', dot: 'bg-emerald-600' },
  amber: { label: 'Amber · Nhắc hạn & Bổ sung', variant: 'warning', dot: 'bg-amber-500' },
  rose: { label: 'Crimson · Khẩn cấp & Cảnh báo', variant: 'danger', dot: 'bg-rose-600' },
};

const OUTBOX_STATUS_META = {
  sent: { label: 'Đã gửi SMTP thật', variant: 'success' },
  queued_outbox: { label: 'Hộp thư mô phỏng', variant: 'indigo' },
  smtp_fallback_outbox: { label: 'Lỗi SMTP (Dự phòng)', variant: 'warning' },
  skipped_trigger_off: { label: 'Đã chặn (Tắt thanh trượt)', variant: 'neutral' },
  skipped_no_email: { label: 'Bỏ qua (Thiếu email)', variant: 'neutral' },
};

/**
 * Thanh trượt True / False chuẩn Accessibility (role="switch") để bật/tắt từng luồng gửi Email.
 */
function EmailToggleSwitch({ checked, onChange, disabled = false, label = '' }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-primary ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500'
          : 'bg-slate-300 border-slate-300 dark:bg-slate-700 dark:border-slate-600'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

export function EmailTemplateStudioPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((s) => s.user);

  const [studioTab, setStudioTab] = useState('preview'); // 'preview' | 'triggers' | 'broadcast'
  const [selectedKey, setSelectedKey] = useState('password_reset_otp');
  const [selectedVariant, setSelectedVariant] = useState('');
  const [previewDevice, setPreviewDevice] = useState('desktop'); // 'desktop' | 'mobile' | 'text'
  const [testRecipient, setTestRecipient] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [savingSwitchKey, setSavingSwitchKey] = useState('');

  // State chân thư tùy chỉnh
  const [signatureTitle, setSignatureTitle] = useState('');
  const [footerNote, setFooterNote] = useState('');
  const [savingFooter, setSavingFooter] = useState(false);

  // State soạn thông báo chủ động (Broadcast)
  const [bcRoles, setBcRoles] = useState([ROLES.FACULTY_LEADER, ROLES.LECTURER]);
  const [bcUnitId, setBcUnitId] = useState('');
  const [bcTone, setBcTone] = useState('indigo');
  const [bcBadge, setBcBadge] = useState('Thông báo Đợt NCKH Toàn trường');
  const [bcSubject, setBcSubject] = useState(
    'Thông báo Mở cổng tiếp nhận Thuyết minh Đề tài NCKH Năm học 2026–2027'
  );
  const [bcWindowName, setBcWindowName] = useState(
    'Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học 2026–2027'
  );
  const [bcDeadline, setBcDeadline] = useState('31/03/2027 23:59');
  const [bcMessage, setBcMessage] = useState(
    'Phòng Quản lý Khoa học và Xuất bản trân trọng thông báo mở cổng tiếp nhận thuyết minh đề xuất Đề tài NCKH Giảng viên và Đề tài NCKH & Khởi nghiệp Sinh viên trực tuyến trên hệ thống VHB IRIS.\n\nĐề nghị các Khoa chuyên môn phổ biến tới đội ngũ Giảng viên và Sinh viên đăng ký đúng thời hạn quy định.'
  );
  const [bcCtaLabel, setBcCtaLabel] = useState('Đăng nhập & Nộp thuyết minh trực tuyến');
  const [bcCtaPath, setBcCtaPath] = useState('/de-tai');
  const [bcMaxRecipients, setBcMaxRecipients] = useState(100);
  const [bcDryRunInfo, setBcDryRunInfo] = useState(null);
  const [bcChecking, setBcChecking] = useState(false);
  const [bcSending, setBcSending] = useState(false);

  // Phân trang cho Nhật ký Hộp thư đã gửi (tuân thủ bắt buộc GEMINI.md)
  const [outboxPage, setOutboxPage] = useState(1);
  const [outboxLimit, setOutboxLimit] = useState(10);

  const overviewQuery = useQuery({
    queryKey: ['system', 'email-templates-overview'],
    queryFn: systemAdminApi.getEmailTemplatesOverview,
  });

  const unitsQuery = useQuery({
    queryKey: ['units', 'all'],
    queryFn: () => catalogsApi.listUnits({ all: 'true' }),
  });

  const overviewData = overviewQuery.data?.data;
  const templates = useMemo(() => overviewData?.templates || [], [overviewData]);
  const triggers = useMemo(() => overviewData?.emailTriggers || {}, [overviewData]);
  const masterEnabled = overviewData?.emailMasterEnabled !== false;
  const emailStatus = overviewData?.emailStatus || {};

  useEffect(() => {
    if (overviewData) {
      setSignatureTitle((prev) => prev || overviewData.emailSignatureTitle || '');
      setFooterNote((prev) => prev || overviewData.emailFooterNote || '');
      setTestRecipient(
        (prev) => prev || currentUser?.email || overviewData.contactEmail || 'dovankhoa091@gmail.com'
      );
    }
  }, [overviewData, currentUser?.email]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.key === selectedKey) || templates[0] || null,
    [templates, selectedKey]
  );

  useEffect(() => {
    if (selectedTemplate) {
      const firstVar = selectedTemplate.variants?.[0]?.value || '';
      setSelectedVariant(firstVar);
    }
  }, [selectedTemplate]);

  // Render động khi đổi biến thể (variant) trên mẫu đang xem — khóa chặt theo selectedTemplate.key để không giữ dữ liệu cũ từ keepPreviousData
  const defaultVariantForSelected = selectedTemplate?.variants?.[0]?.value || '';
  const hasActiveVariantOverride = Boolean(
    selectedTemplate &&
      Array.isArray(selectedTemplate.variants) &&
      selectedTemplate.variants.some((v) => v.value === selectedVariant) &&
      selectedVariant !== defaultVariantForSelected
  );

  const variantPreviewQuery = useQuery({
    queryKey: ['system', 'email-preview-variant', selectedTemplate?.key, selectedVariant],
    queryFn: () =>
      systemAdminApi.previewEmailTemplate({
        templateKey: selectedTemplate.key,
        variant: selectedVariant,
      }),
    placeholderData: undefined,
    enabled: hasActiveVariantOverride,
  });

  const activePreview =
    (hasActiveVariantOverride ? variantPreviewQuery.data?.data : null) ||
    selectedTemplate?.preview || { subject: '', html: '', text: '', tone: 'indigo' };

  // Debounce 500ms cho bản xem trước trực tiếp của trình Soạn Thông báo Toàn trường
  const debouncedBroadcastDraft = useDebounce(
    JSON.stringify({
      bcTone,
      bcBadge,
      bcSubject,
      bcWindowName,
      bcDeadline,
      bcMessage,
      bcCtaLabel,
      bcCtaPath,
    }),
    500
  );

  const broadcastPreviewQuery = useQuery({
    queryKey: ['system', 'email-broadcast-preview', debouncedBroadcastDraft],
    queryFn: () => {
      const parsed = JSON.parse(debouncedBroadcastDraft);
      return systemAdminApi.previewEmailTemplate({
        templateKey: 'campus_announcement',
        customPayload: {
          tone: parsed.bcTone,
          badgeText: parsed.bcBadge,
          subjectTitle: parsed.bcSubject,
          windowName: parsed.bcWindowName,
          deadlineText: parsed.bcDeadline,
          messageBody: parsed.bcMessage,
          ctaLabel: parsed.bcCtaLabel,
          ctaPath: parsed.bcCtaPath,
        },
      });
    },
    enabled: studioTab === 'broadcast',
  });

  const groupedTemplates = useMemo(() => {
    const map = new Map();
    for (const tpl of templates) {
      const list = map.get(tpl.group) || {
        group: tpl.group,
        groupLabel: tpl.groupLabel,
        items: [],
      };
      list.items.push(tpl);
      map.set(tpl.group, list);
    }
    return Array.from(map.values());
  }, [templates]);

  const activeTriggerCount = useMemo(
    () =>
      templates.filter((t) => t.triggerable && Boolean(triggers[t.key])).length,
    [templates, triggers]
  );
  const totalTriggerableCount = useMemo(
    () => templates.filter((t) => t.triggerable).length,
    [templates]
  );

  const handleToggleMaster = async (nextVal) => {
    setSavingSwitchKey('__master__');
    try {
      const res = await systemAdminApi.updateEmailTriggers({
        emailMasterEnabled: Boolean(nextVal),
      });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'db-settings'] });
    } catch (err) {
      toast.error(err.message || 'Không thể cập nhật công tắc Email tổng.');
    } finally {
      setSavingSwitchKey('');
    }
  };

  const handleToggleSingleTrigger = async (triggerKey, nextVal) => {
    setSavingSwitchKey(triggerKey);
    try {
      const res = await systemAdminApi.updateEmailTriggers({
        emailTriggers: { [triggerKey]: Boolean(nextVal) },
      });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'db-settings'] });
    } catch (err) {
      toast.error(err.message || 'Không thể lưu trạng thái thanh trượt.');
    } finally {
      setSavingSwitchKey('');
    }
  };

  const handleApplyPreset = async (presetMode) => {
    let nextMap = {};
    if (presetMode === 'minimal_security') {
      nextMap = {
        password_reset_otp: true,
        account_provisioned: false,
        admin_password_reset: true,
        proposal_submitted: false,
        proposal_faculty_reviewed: false,
        proposal_office_approved: false,
        project_accepted_certificate: false,
        disbursement_review_result: false,
        disbursement_confirm_request: false,
        disbursement_discrepancy_alert: false,
        deadline_reminder: false,
        campus_announcement: true,
      };
    } else if (presetMode === 'recommended_quota') {
      nextMap = {
        password_reset_otp: true,
        account_provisioned: false,
        admin_password_reset: true,
        proposal_submitted: true,
        proposal_faculty_reviewed: true,
        proposal_office_approved: true,
        project_accepted_certificate: true,
        disbursement_review_result: false,
        disbursement_confirm_request: true,
        disbursement_discrepancy_alert: true,
        deadline_reminder: true,
        campus_announcement: true,
      };
    } else {
      nextMap = {
        password_reset_otp: true,
        account_provisioned: true,
        admin_password_reset: true,
        proposal_submitted: true,
        proposal_faculty_reviewed: true,
        proposal_office_approved: true,
        project_accepted_certificate: true,
        disbursement_review_result: true,
        disbursement_confirm_request: true,
        disbursement_discrepancy_alert: true,
        deadline_reminder: true,
        campus_announcement: true,
      };
    }

    setSavingSwitchKey('__preset__');
    try {
      const res = await systemAdminApi.updateEmailTriggers({
        emailMasterEnabled: true,
        emailTriggers: nextMap,
      });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
    } catch (err) {
      toast.error(err.message || 'Không thể áp dụng gói giới hạn gửi.');
    } finally {
      setSavingSwitchKey('');
    }
  };

  const handleSaveFooterBranding = async (e) => {
    e?.preventDefault();
    setSavingFooter(true);
    try {
      await systemAdminApi.updateEmailTriggers({
        emailSignatureTitle: signatureTitle,
        emailFooterNote: footerNote,
      });
      toast.success('Đã lưu chữ ký đơn vị & ghi chú chân thư cho toàn bộ 13 mẫu Email.');
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
    } catch (err) {
      toast.error(err.message || 'Lỗi lưu cấu hình chân thư.');
    } finally {
      setSavingFooter(false);
    }
  };

  const handleSendTestTemplate = async (e) => {
    e?.preventDefault();
    if (!selectedTemplate) return;
    const target = testRecipient.trim();
    if (!target || !target.includes('@')) {
      toast.warning('Vui lòng nhập địa chỉ Email nhận thư thử nghiệm hợp lệ.');
      return;
    }
    setSendingTest(true);
    try {
      const res = await systemAdminApi.sendTemplateTestEmail({
        templateKey: selectedTemplate.key,
        variant: selectedVariant,
        to: target,
      });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
    } catch (err) {
      toast.error(err.message || 'Không thể gửi email thử nghiệm.');
    } finally {
      setSendingTest(false);
    }
  };

  const toggleBroadcastRole = (roleKey) => {
    setBcDryRunInfo(null);
    setBcRoles((prev) =>
      prev.includes(roleKey) ? prev.filter((r) => r !== roleKey) : [...prev, roleKey]
    );
  };

  const handleCheckBroadcastAudience = async () => {
    if (bcRoles.length === 0) {
      toast.warning('Vui lòng chọn ít nhất 01 nhóm vai trò nhận thông báo.');
      return;
    }
    setBcChecking(true);
    try {
      const res = await systemAdminApi.broadcastCampusEmail({
        targetRoles: bcRoles,
        unitId: bcUnitId,
        tone: bcTone,
        badgeText: bcBadge,
        subjectTitle: bcSubject,
        windowName: bcWindowName,
        deadlineText: bcDeadline,
        messageBody: bcMessage,
        ctaLabel: bcCtaLabel,
        ctaPath: bcCtaPath,
        maxRecipients: bcMaxRecipients,
        dryRun: true,
      });
      setBcDryRunInfo(res.data);
      toast.info(res.message);
    } catch (err) {
      toast.error(err.message || 'Không thể kiểm tra danh sách người nhận.');
    } finally {
      setBcChecking(false);
    }
  };

  const handleDispatchBroadcast = async () => {
    if (bcRoles.length === 0) {
      toast.warning('Vui lòng chọn ít nhất 01 nhóm vai trò nhận thông báo.');
      return;
    }
    setBcSending(true);
    try {
      const res = await systemAdminApi.broadcastCampusEmail({
        targetRoles: bcRoles,
        unitId: bcUnitId,
        tone: bcTone,
        badgeText: bcBadge,
        subjectTitle: bcSubject,
        windowName: bcWindowName,
        deadlineText: bcDeadline,
        messageBody: bcMessage,
        ctaLabel: bcCtaLabel,
        ctaPath: bcCtaPath,
        maxRecipients: bcMaxRecipients,
        dryRun: false,
      });
      toast.success(res.message);
      setBcDryRunInfo(null);
      queryClient.invalidateQueries({ queryKey: ['system', 'email-templates-overview'] });
    } catch (err) {
      toast.error(err.message || 'Không thể phát thông báo Email.');
    } finally {
      setBcSending(false);
    }
  };

  if (overviewQuery.isLoading && !overviewData) {
    return (
      <Card className="p-10 flex items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner />
        <span>Đang tải bộ 13 mẫu Email VHB IRIS và cấu hình thanh trượt điều phối...</span>
      </Card>
    );
  }

  const outboxItems = emailStatus.recentOutbox || [];
  const totalOutboxPages = Math.max(1, Math.ceil(outboxItems.length / outboxLimit));
  const safeOutboxPage = Math.min(outboxPage, totalOutboxPages);
  const pagedOutbox = outboxItems.slice(
    (safeOutboxPage - 1) * outboxLimit,
    safeOutboxPage * outboxLimit
  );

  const unitOptions = [
    { value: '', label: 'Toàn trường (Tất cả Khoa / Đơn vị)' },
    ...(unitsQuery.data?.data || []).map((u) => ({
      value: u._id,
      label: `${u.code} – ${u.name}`,
    })),
  ];

  const activeToneMeta = TONE_BADGE_META[activePreview.tone] || TONE_BADGE_META.indigo;

  return (
    <div className="space-y-4">
      {/* THANH ĐIỀU KHIỂN TỔNG: CÔNG TẮC MASTER + TRẠNG THÁI SMTP + GÓI GIỚI HẠN QUOTA NHANH */}
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-primary/25 bg-gradient-to-r from-accent-soft/70 via-card to-card">
        <div className="flex items-start sm:items-center gap-3.5">
          <EmailToggleSwitch
            checked={masterEnabled}
            disabled={savingSwitchKey === '__master__'}
            onChange={handleToggleMaster}
            label="Bật hoặc tắt tổng toàn bộ Email tự động"
          />
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-extrabold text-heading">
                Công tắc Tổng Gửi Email Tự động:{' '}
                <span className={masterEnabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'}>
                  {masterEnabled ? 'ĐANG BẬT' : 'ĐANG TẠM TẮT'}
                </span>
              </p>
              <Badge variant={masterEnabled ? 'success' : 'neutral'}>
                Đang mở {masterEnabled ? activeTriggerCount : 0}/{totalTriggerableCount} luồng sự kiện
              </Badge>
              <Badge variant={emailStatus.smtpConfigured ? 'indigo' : 'warning'}>
                {emailStatus.smtpConfigured
                  ? `SMTP Thực: ${emailStatus.smtpHost}`
                  : 'Hộp thư Mô phỏng Nội bộ'}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Gạt thanh trượt từng mục bên dưới để chỉ cho phép gửi Email ở các nghiệp vụ cần thiết, giúp kiểm soát chặt hạn mức gửi mỗi ngày của máy chủ Gmail / SMTP.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={Boolean(savingSwitchKey)}
            onClick={() => handleApplyPreset('minimal_security')}
          >
            Chỉ bật OTP &amp; Mật khẩu
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={Boolean(savingSwitchKey)}
            onClick={() => handleApplyPreset('recommended_quota')}
          >
            Gói Khuyên dùng (Tiết kiệm)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            leftIcon={Settings2}
            onClick={() => navigate('/he-thong?tab=settings')}
          >
            Cấu hình SMTP
          </Button>
        </div>
      </Card>

      {/* 3 CHẾ ĐỘ TRONG TRUNG TÂM EMAIL */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-xl bg-muted gap-1">
          <button
            type="button"
            onClick={() => setStudioTab('preview')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              studioTab === 'preview'
                ? 'bg-card text-heading shadow-xs'
                : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span>Xem trước 13 Mẫu Email &amp; Gửi thử</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('triggers')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              studioTab === 'triggers'
                ? 'bg-card text-heading shadow-xs'
                : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Thanh trượt Bật / Tắt từng Nghiệp vụ ({activeTriggerCount}/{totalTriggerableCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('broadcast')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              studioTab === 'broadcast'
                ? 'bg-card text-heading shadow-xs'
                : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Megaphone className="w-4 h-4 shrink-0" />
            <span>Phát Thông báo Email &amp; Nhật ký Gửi ({outboxItems.length})</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: XEM TRƯỚC TRỰC QUAN 13 MẪU EMAIL & GỬI THỬ ==================== */}
      {studioTab === 'preview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Cột trái: Danh sách 13 Mẫu theo 4 nhóm kèm Thanh trượt Bật/Tắt nhanh */}
          <Card className="lg:col-span-4 p-3.5 space-y-3.5 max-h-[760px] overflow-y-auto">
            {groupedTemplates.map((grp) => (
              <div key={grp.group} className="space-y-1.5">
                <p className="px-2 text-[11px] font-extrabold uppercase tracking-wider text-primary">
                  {grp.groupLabel}
                </p>
                <div className="space-y-1">
                  {grp.items.map((tpl) => {
                    const isSelected = selectedTemplate?.key === tpl.key;
                    const isOn = tpl.triggerable ? Boolean(triggers[tpl.key]) : true;
                    const toneDot = TONE_BADGE_META[tpl.tone]?.dot || 'bg-primary';
                    return (
                      <div
                        key={tpl.key}
                        onClick={() => {
                          setSelectedKey(tpl.key);
                          setSelectedVariant(tpl.variants?.[0]?.value || '');
                        }}
                        className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-accent-soft border-primary shadow-2xs'
                            : 'bg-surface-subtle/65 border-border hover:border-primary/40'
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${toneDot}`} />
                            <p className="text-xs font-bold text-heading truncate">
                              {tpl.title}
                            </p>
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-2 leading-snug">
                            {tpl.description}
                          </p>
                        </div>

                        {tpl.triggerable ? (
                          <div className="shrink-0 pt-0.5" title={isOn ? 'Đang bật tự động gửi' : 'Đang tắt tự động gửi'}>
                            <EmailToggleSwitch
                              checked={masterEnabled && isOn}
                              disabled={!masterEnabled || savingSwitchKey === tpl.key}
                              onChange={(val) => handleToggleSingleTrigger(tpl.key, val)}
                              label={`Bật/tắt gửi tự động cho ${tpl.title}`}
                            />
                          </div>
                        ) : (
                          <Badge variant="indigo" className="shrink-0 text-[10px]">
                            Thủ công
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </Card>

          {/* Cột phải: Khung Xem trước HTML thực tế (Máy tính / Điện thoại / Text) & Ô Gửi thử về Gmail */}
          <Card className="lg:col-span-8 p-4 sm:p-5 space-y-4">
            {selectedTemplate && (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-heading">
                        {selectedTemplate.title}
                      </h3>
                      <Badge variant={activeToneMeta.variant}>{activeToneMeta.label}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Người nhận thực tế: <strong className="text-foreground">{selectedTemplate.recipientHint}</strong>
                    </p>
                  </div>

                  {/* Bộ chuyển Máy tính / Điện thoại / Văn bản thuần */}
                  <div className="inline-flex p-1 rounded-xl bg-muted gap-1 shrink-0">
                    {[
                      { key: 'desktop', label: 'Máy tính', icon: Monitor },
                      { key: 'mobile', label: 'Điện thoại', icon: Smartphone },
                      { key: 'text', label: 'Text thuần', icon: FileText },
                    ].map((m) => {
                      const MIcon = m.icon;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setPreviewDevice(m.key)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            previewDevice === m.key
                              ? 'bg-card text-heading shadow-2xs'
                              : 'text-muted-foreground hover:text-heading'
                          }`}
                        >
                          <MIcon className="w-3.5 h-3.5" />
                          <span>{m.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chọn Tình huống Biến thể (nếu mẫu có 2 trạng thái Duyệt / Từ chối / Quá hạn) & Thanh trượt trực tiếp */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-subtle p-3 rounded-xl border border-border">
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-xs text-muted-foreground">
                      Từ: <strong className="text-foreground font-mono text-[11.5px]">{emailStatus.from || '"VHB IRIS – Phòng QLKH & Xuất bản" <qlkh@vhbiris.io.vn>'}</strong>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Tiêu đề thư: <strong className="text-heading">{activePreview.subject}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {selectedTemplate.variants?.length > 0 && (
                      <div className="min-w-[230px]">
                        <Select
                          value={selectedVariant}
                          onChange={(e) => setSelectedVariant(e.target.value)}
                          options={selectedTemplate.variants}
                        />
                      </div>
                    )}

                    {selectedTemplate.triggerable && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-semibold">
                        <span>Tự động gửi:</span>
                        <EmailToggleSwitch
                          checked={masterEnabled && Boolean(triggers[selectedTemplate.key])}
                          disabled={!masterEnabled || savingSwitchKey === selectedTemplate.key}
                          onChange={(val) => handleToggleSingleTrigger(selectedTemplate.key, val)}
                          label="Bật tắt tự động gửi mẫu đang chọn"
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Khung Iframe cách ly hiển thị chuẩn 100% hộp thư Gmail */}
                <div className="rounded-2xl bg-[#E9EEF8] dark:bg-[#090D1D] border border-border p-3 sm:p-5 flex justify-center overflow-x-auto">
                  {previewDevice === 'text' ? (
                    <pre className="w-full max-w-[640px] p-4 rounded-xl bg-card border border-border text-xs font-mono whitespace-pre-wrap text-foreground leading-relaxed">
                      {activePreview.text}
                    </pre>
                  ) : (
                    <div
                      className={`transition-all duration-300 bg-white rounded-2xl shadow-md overflow-hidden border border-slate-200 ${
                        previewDevice === 'mobile' ? 'w-[375px]' : 'w-full max-w-[660px]'
                      }`}
                    >
                      <iframe
                        title={`Xem trước mẫu Email ${selectedTemplate.title}`}
                        srcDoc={activePreview.html}
                        sandbox="allow-same-origin"
                        className="w-full h-[560px] border-0 bg-white block"
                      />
                    </div>
                  )}
                </div>

                {/* Thanh Gửi thử chính Mẫu Email đang xem về Gmail thật */}
                <form
                  onSubmit={handleSendTestTemplate}
                  className="pt-2 border-t border-border flex flex-col sm:flex-row sm:items-end gap-2.5"
                >
                  <div className="flex-1">
                    <Input
                      label={`Gửi thử mẫu “${selectedTemplate.title}” về hộp thư Email thực tế`}
                      type="email"
                      value={testRecipient}
                      onChange={(e) => setTestRecipient(e.target.value)}
                      placeholder="Nhập địa chỉ Gmail cần nhận thử mẫu này..."
                    />
                  </div>
                  <Button
                    type="submit"
                    leftIcon={Send}
                    loading={sendingTest}
                    className="shrink-0"
                  >
                    Gửi thử mẫu này
                  </Button>
                </form>
              </>
            )}
          </Card>
        </div>
      )}

      {/* ==================== TAB 2: MA TRẬN THANH TRƯỢT GIỚI HẠN GỬI & TÙY CHỈNH CHÂN THƯ ==================== */}
      {studioTab === 'triggers' && (
        <div className="space-y-4">
          {!masterEnabled && (
            <Card className="p-3.5 border-rose-300 bg-rose-50/80 dark:bg-rose-500/12 dark:border-rose-400/30 flex items-center gap-2.5 text-xs text-rose-900 dark:text-rose-200">
              <ShieldAlert className="w-4.5 h-4.5 shrink-0 text-rose-600" />
              <span>
                <strong>Công tắc Tổng hiện đang TẮT:</strong> Không có bất kỳ Email tự động nào được gửi đi cho đến khi bạn gạt bật lại Công tắc Tổng ở thanh trên cùng.
              </span>
            </Card>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {groupedTemplates.map((grp) => {
              const triggerItems = grp.items.filter((i) => i.triggerable);
              if (triggerItems.length === 0) return null;
              return (
                <Card key={grp.group} className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center justify-between border-b border-border pb-2.5">
                    <h3 className="text-sm font-extrabold text-heading flex items-center gap-2">
                      <Mail className="w-4 h-4 text-primary" />
                      <span>{grp.groupLabel}</span>
                    </h3>
                    <Badge variant="indigo">
                      Bật {triggerItems.filter((i) => Boolean(triggers[i.key])).length}/{triggerItems.length}
                    </Badge>
                  </div>

                  <div className="space-y-2.5">
                    {triggerItems.map((item) => {
                      const checked = Boolean(triggers[item.key]);
                      return (
                        <div
                          key={item.key}
                          className="p-3 rounded-xl bg-surface-subtle border border-border flex items-start justify-between gap-3"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-xs font-bold text-heading">{item.title}</p>
                              <Badge variant={checked && masterEnabled ? 'success' : 'neutral'}>
                                {checked && masterEnabled ? 'Đang cho phép gửi' : 'Đang chặn gửi'}
                              </Badge>
                            </div>
                            <p className="text-[11.5px] text-muted-foreground leading-relaxed">
                              {item.description}
                            </p>
                            <p className="text-[11px] text-primary font-medium">
                              Đối tượng nhận: {item.recipientHint}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedKey(item.key);
                                setStudioTab('preview');
                              }}
                              className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Xem mẫu
                            </button>
                            <EmailToggleSwitch
                              checked={checked}
                              disabled={savingSwitchKey === item.key}
                              onChange={(val) => handleToggleSingleTrigger(item.key, val)}
                              label={`Thanh trượt bật tắt ${item.title}`}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Khối Tùy chỉnh Chữ ký & Ghi chú Chân thư chung cho 13 mẫu Email */}
          <Card className="p-4 sm:p-5">
            <form onSubmit={handleSaveFooterBranding} className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <h3 className="text-sm font-extrabold text-heading">
                    Tùy biến Chữ ký Đơn vị &amp; Ghi chú Chân thư Chung
                  </h3>
                </div>
                <Button type="submit" size="sm" leftIcon={Save} loading={savingFooter}>
                  Lưu Chữ ký &amp; Chân thư
                </Button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                <Input
                  label="Chức danh / Đơn vị ký tên cuối thư"
                  value={signatureTitle}
                  onChange={(e) => setSignatureTitle(e.target.value)}
                  placeholder="Phòng Quản lý Khoa học và Xuất bản"
                />
                <div className="lg:col-span-2">
                  <Input
                    label="Ghi chú pháp lý / hướng dẫn tự động ở chân mọi Email"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    placeholder="Thư điện tử này được gửi tự động từ Hệ thống VHB IRIS..."
                  />
                </div>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* ==================== TAB 3: SOẠN PHÁT THÔNG BÁO TOÀN TRƯỜNG & NHẬT KÝ HỘP THƯ ==================== */}
      {studioTab === 'broadcast' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <Card className="xl:col-span-6 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-primary" />
                  <h3 className="text-sm font-extrabold text-heading">
                    Soạn &amp; Gửi Thông báo Email theo Nhóm Vai trò / Khoa
                  </h3>
                </div>
                <Badge variant={triggers.campus_announcement && masterEnabled ? 'success' : 'warning'}>
                  {triggers.campus_announcement && masterEnabled ? 'Sẵn sàng gửi' : 'Đang tắt công tắc'}
                </Badge>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-heading">1. Chọn nhóm Vai trò nhận thư:</p>
                <div className="flex flex-wrap gap-2">
                  {[
                    ROLES.FACULTY_LEADER,
                    ROLES.LECTURER,
                    ROLES.STUDENT,
                    ROLES.STAFF,
                    ROLES.ADMIN,
                  ].map((rKey) => {
                    const active = bcRoles.includes(rKey);
                    return (
                      <button
                        key={rKey}
                        type="button"
                        onClick={() => toggleBroadcastRole(rKey)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-white border-primary'
                            : 'bg-surface-subtle text-foreground border-border hover:border-primary/40'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{ROLE_LABELS[rKey]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <Select
                    label="Giới hạn theo Khoa / Đơn vị"
                    value={bcUnitId}
                    onChange={(e) => {
                      setBcUnitId(e.target.value);
                      setBcDryRunInfo(null);
                    }}
                    options={unitOptions}
                  />
                </div>
                <Input
                  label="Trần số thư tối đa / đợt"
                  type="number"
                  min={1}
                  max={300}
                  value={bcMaxRecipients}
                  onChange={(e) => setBcMaxRecipients(Number(e.target.value) || 50)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Tone màu biểu mẫu Email"
                  value={bcTone}
                  onChange={(e) => setBcTone(e.target.value)}
                  options={[
                    { value: 'indigo', label: 'Royal Indigo (Thông báo chuẩn)' },
                    { value: 'emerald', label: 'Emerald (Phát động / Chúc mừng)' },
                    { value: 'amber', label: 'Amber (Lưu ý hạn nộp)' },
                    { value: 'rose', label: 'Crimson (Thông báo khẩn)' },
                  ]}
                />
                <Input
                  label="Nhãn huy hiệu đầu thư"
                  value={bcBadge}
                  onChange={(e) => setBcBadge(e.target.value)}
                />
              </div>

              <Input
                label="Tiêu đề Email thông báo"
                value={bcSubject}
                onChange={(e) => setBcSubject(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Tên đợt triển khai (Tùy chọn)"
                  value={bcWindowName}
                  onChange={(e) => setBcWindowName(e.target.value)}
                />
                <Input
                  label="Thời hạn tiếp nhận (Tùy chọn)"
                  value={bcDeadline}
                  onChange={(e) => setBcDeadline(e.target.value)}
                />
              </div>

              <Textarea
                label="Nội dung thông báo chi tiết"
                rows={4}
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Nhãn nút hành động (CTA)"
                  value={bcCtaLabel}
                  onChange={(e) => setBcCtaLabel(e.target.value)}
                />
                <Input
                  label="Đường dẫn đích trên vhbiris.io.vn"
                  value={bcCtaPath}
                  onChange={(e) => setBcCtaPath(e.target.value)}
                  placeholder="/de-tai"
                />
              </div>

              {bcDryRunInfo && (
                <div className="p-3 rounded-xl bg-accent-soft border border-primary/25 text-xs space-y-1">
                  <p className="font-bold text-heading">
                    Đối tượng khớp bộ lọc: {bcDryRunInfo.validEmailCount} người có địa chỉ Email hợp lệ (Sẽ gửi đợt này:{' '}
                    <span className="text-primary">{bcDryRunInfo.willSendCount} thư</span>)
                  </p>
                  {bcDryRunInfo.sampleRecipients?.length > 0 && (
                    <p className="text-muted-foreground">
                      Ví dụ người nhận:{' '}
                      {bcDryRunInfo.sampleRecipients
                        .slice(0, 4)
                        .map((r) => `${r.fullName} (${r.email})`)
                        .join(', ')}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  leftIcon={Users}
                  loading={bcChecking}
                  onClick={handleCheckBroadcastAudience}
                >
                  Kiểm tra số người nhận
                </Button>
                <Button
                  type="button"
                  leftIcon={Send}
                  loading={bcSending}
                  onClick={handleDispatchBroadcast}
                >
                  Phát Thông báo Email
                </Button>
              </div>
            </Card>

            {/* Cột phải: Xem trước trực tiếp mẫu Thông báo đang soạn (500ms debounce) */}
            <Card className="xl:col-span-6 p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <p className="text-sm font-extrabold text-heading">
                  Xem trước Trực tiếp Bản Thông báo Sẽ Gửi
                </p>
                <Badge variant="indigo">Cập nhật tự động 500ms</Badge>
              </div>
              <div className="rounded-2xl bg-[#E9EEF8] dark:bg-[#090D1D] border border-border p-3">
                <iframe
                  title="Xem trước thông báo toàn trường"
                  srcDoc={broadcastPreviewQuery.data?.data?.html || activePreview.html}
                  sandbox="allow-same-origin"
                  className="w-full h-[540px] rounded-xl border-0 bg-white block"
                />
              </div>
            </Card>
          </div>

          {/* Bảng Nhật ký Hộp thư Gửi đi Gần đây (kèm Phân trang chuẩn GEMINI.md) */}
          <Card className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-extrabold text-heading">
                  Nhật ký Điều phối &amp; Chuyển phát Email Gần đây
                </h3>
              </div>
              <Badge variant="neutral">Tổng {outboxItems.length} bản ghi trong phiên</Badge>
            </div>

            {pagedOutbox.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">
                Chưa phát sinh lượt gửi hoặc chặn Email nào trong phiên hoạt động hiện tại.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground bg-surface-subtle">
                      <th className="py-2.5 px-3 font-bold">Thời gian</th>
                      <th className="py-2.5 px-3 font-bold">Người nhận</th>
                      <th className="py-2.5 px-3 font-bold">Tiêu đề / Sự kiện</th>
                      <th className="py-2.5 px-3 font-bold text-center">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedOutbox.map((entry, idx) => {
                      const st =
                        OUTBOX_STATUS_META[entry.status] || {
                          label: entry.status,
                          variant: 'neutral',
                        };
                      return (
                        <tr
                          key={`${entry.sentAt}-${idx}`}
                          className="border-b border-border/70 hover:bg-surface-subtle/60"
                        >
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {formatDateTimeVN(entry.sentAt)}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-heading">
                              {entry.recipientName || '—'}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {entry.to || '(Chưa có email)'}
                            </p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-foreground">{entry.subject}</p>
                            <p className="font-mono text-[10.5px] text-primary">
                              Luồng: {entry.category}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge variant={st.variant}>{st.label}</Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <Pagination
              compact
              page={safeOutboxPage}
              limit={outboxLimit}
              total={outboxItems.length}
              onPageChange={setOutboxPage}
              onLimitChange={(lim) => {
                setOutboxLimit(lim);
                setOutboxPage(1);
              }}
            />
          </Card>
        </div>
      )}
    </div>
  );
}
