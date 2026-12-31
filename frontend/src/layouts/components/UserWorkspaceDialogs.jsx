import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowUpRight,
  Award,
  BookOpenText,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  FolderKanban,
  Globe,
  Mail,
  MonitorCheck,
  Palette,
  Pencil,
  Phone,
  Printer,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { ROLE_LABELS } from '../../config/permissions.js';
import {
  Badge,
  Button,
  Input,
  MediaPreviewModal,
  Modal,
  Pagination,
  Spinner,
  StatusBadge,
  Textarea,
} from '../../components/index.js';
import { authApi } from '../../features/auth/api/auth.api.js';
import { ScientificCvModal } from '../../features/people/components/ScientificCvModal.jsx';
import { disbursementsApi } from '../../features/projects/api/disbursements.api.js';
import { DISBURSEMENT_STATUS_META } from '../../features/projects/lib/disbursementMeta.js';
import {
  formatAuditTargetCode,
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatModuleLabel,
  sanitizeUserFacingText,
} from '../../lib/formatters.js';
import { useAuthStore } from '../../stores/auth.store.js';
import { toast } from '../../stores/toast.store.js';
import {
  getDefaultRoleBio,
  getDefaultRoleHeadline,
  getUserInitials,
  PROFILE_BANNER_OPTIONS,
  resolveProfileBannerStyle,
} from '../lib/profileBanners.js';

function parseBrowserDevice() {
  if (typeof navigator === 'undefined') {
    return { browser: 'Web Browser', os: 'Desktop OS' };
  }
  const ua = navigator.userAgent || '';
  let browser = 'Trình duyệt Web';
  if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Google Chrome';
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (ua.includes('Safari/')) browser = 'Apple Safari';

  let os = 'Hệ điều hành Máy tính';
  if (ua.includes('Windows')) os = 'Microsoft Windows';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS / iPadOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return { browser, os };
}

function buildEditFormFromProfile(p) {
  return {
    fullName: p?.fullName || '',
    positionTitle: p?.positionTitle || '',
    bio: p?.bio || '',
    email: p?.email || '',
    phone: p?.phone || '',
    orcid: p?.orcid || '',
    googleScholarUrl: p?.googleScholarUrl || '',
    scopusId: p?.scopusId || '',
    bannerPreset: p?.bannerPreset || 'royal_indigo',
    bannerCustomColor: p?.bannerCustomColor || '#2B3B96',
    avatarUrl: p?.avatarUrl || '',
    bankName: p?.bankInfo?.bankName || '',
    accountNumber: p?.bankInfo?.accountNumber || '',
    accountHolder: p?.bankInfo?.accountHolder || p?.fullName || '',
    branch: p?.bankInfo?.branch || '',
  };
}

/**
 * 1. Modal Hồ sơ Người dùng phong cách Discord Profile Card (Không Footer dưới đáy, Banner tùy biến + Avatar đè viền + 4 Tab cá nhân).
 */
export function UserProfileModal({ open, onClose, onNavigate }) {
  const queryClient = useQueryClient();
  const { user, setSession } = useAuthStore();
  const avatarInputRef = useRef(null);

  const [activeTab, setActiveTab] = useState('about'); // 'about' | 'works' | 'finance' | 'activity'
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(() => buildEditFormFromProfile(user));
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarDragging, setAvatarDragging] = useState(false);
  const [previewAvatarOpen, setPreviewAvatarOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [confirmingDisbursementId, setConfirmingDisbursementId] = useState(null);
  const [activityPage, setActivityPage] = useState(1);
  const [cvOpen, setCvOpen] = useState(false);

  const workspaceQuery = useQuery({
    queryKey: ['auth', 'my-workspace', user?._id, { activityPage }],
    enabled: Boolean(open && user?._id),
    queryFn: () =>
      authApi.getMyWorkspace({
        activityPage,
        activityLimit: 6,
      }),
  });

  const liveProfile = workspaceQuery.data?.data?.profile || user;
  const research = workspaceQuery.data?.data?.research || null;
  const finance = workspaceQuery.data?.data?.finance || null;
  const activities = workspaceQuery.data?.data?.activities || null;

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e) => {
      if (e.key === 'Escape') {
        if (editing) {
          setEditing(false);
        } else {
          onClose?.();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [open, editing, onClose]);

  useEffect(() => {
    if (open) {
      setEditing(false);
      setActiveTab('about');
      setActivityPage(1);
    }
  }, [open]);

  if (!open || !user) return null;

  const startEditing = () => {
    setForm(buildEditFormFromProfile(liveProfile));
    setEditing(true);
  };

  const copyText = async (key, val) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(key);
      toast.info('Đã sao chép vào bộ nhớ tạm.');
      setTimeout(() => setCopiedField(''), 1800);
    } catch {
      // ignore
    }
  };

  const processAvatarFile = async (file) => {
    if (!file) return;
    const lower = String(file.name || '').toLowerCase();
    if (!/\.(jpg|jpeg|png|webp)$/.test(lower)) {
      toast.warning('Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.warning('Ảnh đại diện vượt quá 5 MB. Vui lòng chọn ảnh nhẹ hơn.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const res = await authApi.uploadAvatar(file);
      if (res?.data) {
        setSession(res.data);
        setFailedAvatarUrl(null);
        setForm((prev) => ({ ...prev, avatarUrl: res.data.avatarUrl || '' }));
        queryClient.invalidateQueries({ queryKey: ['auth', 'my-workspace'] });
      }
      toast.success(res.message || 'Đã cập nhật ảnh đại diện.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (avatarInputRef.current) avatarInputRef.current.value = '';
    await processAvatarFile(file);
  };

  const handleAvatarDrop = async (e) => {
    e.preventDefault();
    setAvatarDragging(false);
    const file = e.dataTransfer?.files?.[0];
    await processAvatarFile(file);
  };

  const handleSaveProfile = async (e) => {
    e?.preventDefault();
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      toast.warning('Vui lòng nhập Họ và tên hiển thị tối thiểu 2 ký tự.');
      return;
    }

    setSaving(true);
    try {
      const res = await authApi.updateProfile({
        fullName: form.fullName.trim(),
        positionTitle: form.positionTitle.trim(),
        bio: form.bio.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        orcid: form.orcid.trim(),
        googleScholarUrl: form.googleScholarUrl.trim(),
        scopusId: form.scopusId.trim(),
        bannerPreset: form.bannerPreset,
        bannerCustomColor: form.bannerCustomColor,
        avatarUrl: form.avatarUrl.trim(),
        bankInfo: {
          bankName: form.bankName.trim(),
          accountNumber: form.accountNumber.trim(),
          accountHolder: form.accountHolder.trim(),
          branch: form.branch.trim(),
        },
      });
      if (res?.data) {
        setSession(res.data);
        setFailedAvatarUrl(null);
      }
      toast.success(res.message);
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ['auth', 'my-workspace'] });
      queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickConfirmReceipt = async (item) => {
    setConfirmingDisbursementId(item._id);
    try {
      const res = await disbursementsApi.confirmReceipt(item._id, {
        confirmedAmount: item.amount,
        recipientNote: `Xác nhận đã nhận đủ ${formatCurrencyVND(item.amount)} từ trang Hồ sơ cá nhân.`,
      });
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['auth', 'my-workspace'] });
      queryClient.invalidateQueries({ queryKey: ['disbursements'] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setConfirmingDisbursementId(null);
    }
  };

  const activeBannerStyle = editing
    ? resolveProfileBannerStyle(form.bannerPreset, form.bannerCustomColor)
    : resolveProfileBannerStyle(liveProfile.bannerPreset, liveProfile.bannerCustomColor);

  const displayAvatarUrl = editing ? form.avatarUrl : liveProfile.avatarUrl;
  const showAvatarImg = Boolean(displayAvatarUrl) && failedAvatarUrl !== displayAvatarUrl;
  const initials = getUserInitials(editing ? form.fullName : liveProfile.fullName);
  const roleLabel = ROLE_LABELS[liveProfile.role] || liveProfile.role;
  const unitName = liveProfile.unit?.name || 'Phòng Quản lý Khoa học và Xuất bản';
  const headline =
    (editing ? form.positionTitle : liveProfile.positionTitle) ||
    getDefaultRoleHeadline(liveProfile.role);
  const bioText =
    liveProfile.bio || getDefaultRoleBio(liveProfile.role, liveProfile.unit?.name);

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5">
          <div
            className="vhb-backdrop-enter fixed inset-0 bg-[#0B1024]/65 backdrop-blur-[3px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Hồ sơ cá nhân của ${liveProfile.fullName}`}
            className="vhb-modal-enter relative z-10 w-full max-w-[96vw] sm:max-w-2xl md:max-w-3xl lg:max-w-4xl max-h-[92dvh] rounded-3xl bg-card text-foreground border border-border shadow-[0_28px_70px_rgba(6,10,30,0.45)] overflow-hidden flex flex-col"
          >
            {/* 1. ẢNH BÌA BANNER KIỂU DISCORD (FULL-BLEED TOP + NÚT ĐÓNG NỔI) */}
            <div
              style={activeBannerStyle}
              className="relative h-24 sm:h-30 w-full shrink-0 overflow-hidden transition-all duration-300"
            >
              {/* Họa tiết sóng ánh sáng tinh tế trên Banner */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-20 w-64 h-64 rounded-full border-[26px] border-white/10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-24 -bottom-24 w-48 h-48 rounded-full bg-white/[0.06]"
              />

              {/* Nút đóng X nổi góc trên bên phải kiểu Discord (Không có thanh Footer dưới đáy) */}
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng hồ sơ cá nhân"
                className="absolute top-3.5 right-3.5 w-8.5 h-8.5 rounded-full bg-black/30 hover:bg-black/50 text-white backdrop-blur-md flex items-center justify-center transition-colors focus-visible:outline-2 focus-visible:outline-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 2. CHỈ RIÊNG AVATAR ĐÈ VIỀN BANNER; HÀNG NÚT NẰM GỌN TRÊN NỀN CARD BÊN DƯỚI */}
            <div className="px-4 sm:px-7 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5">
                {/* Cụm Avatar Tròn hỗ trợ Kéo-Thả, Đổi ảnh & Phóng to đa phương tiện */}
                <div className="flex items-end gap-2 -mt-13 sm:-mt-14 shrink-0">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setAvatarDragging(true);
                    }}
                    onDragLeave={() => setAvatarDragging(false)}
                    onDrop={handleAvatarDrop}
                    className="relative group"
                  >
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => avatarInputRef.current?.click()}
                      title="Nhấn hoặc kéo-thả ảnh vào đây để đổi Avatar (JPG/PNG/WEBP ≤ 5 MB)"
                      className={`relative w-20 h-20 sm:w-23 sm:h-23 rounded-full ring-[5px] ring-card bg-gradient-to-br from-[#3D52BA] via-[#273896] to-[#141B45] text-white font-extrabold text-xl sm:text-2xl flex items-center justify-center overflow-hidden shadow-md cursor-pointer transition-transform ${
                        avatarDragging ? 'scale-105 ring-primary' : ''
                      }`}
                    >
                      {showAvatarImg ? (
                        <img
                          src={displayAvatarUrl}
                          alt={liveProfile.fullName}
                          onError={() => setFailedAvatarUrl(displayAvatarUrl)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{initials}</span>
                      )}

                      <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        <Camera className="w-4 h-4" />
                        <span>{uploadingAvatar ? 'Đang tải...' : 'Đổi ảnh'}</span>
                      </span>
                    </button>

                    <span
                      title="Đang trực tuyến"
                      className="pointer-events-none absolute bottom-1 right-1 w-4.5 h-4.5 rounded-full bg-emerald-500 ring-4 ring-card"
                    />
                  </div>

                  {showAvatarImg && (
                    <button
                      type="button"
                      onClick={() => setPreviewAvatarOpen(true)}
                      title="Xem phóng to / xoay ảnh đại diện"
                      aria-label="Phóng to ảnh đại diện"
                      className="mb-1 p-1.5 rounded-xl border border-border bg-surface-subtle hover:bg-accent-soft text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Nút Thao tác Hồ sơ ngay dưới Banner (Thay cho thanh Footer cũ) */}
                <div className="flex flex-wrap items-center gap-2 pb-1">
                  {editing ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditing(false)}
                        disabled={saving}
                      >
                        Hủy
                      </Button>
                      <Button
                        size="sm"
                        leftIcon={Check}
                        loading={saving}
                        onClick={handleSaveProfile}
                      >
                        Lưu hồ sơ
                      </Button>
                    </>
                  ) : (
                    <>
                      {liveProfile.personId && (
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={Printer}
                          onClick={() => setCvOpen(true)}
                        >
                          Lý lịch KH (PDF/Word)
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        size="sm"
                        leftIcon={Pencil}
                        onClick={startEditing}
                      >
                        Chỉnh sửa hồ sơ
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Định danh Tên hiển thị, @username, Chức danh & Huy hiệu kiểu Discord */}
              <div className="mt-3 pb-3.5 border-b border-border space-y-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-extrabold text-heading tracking-tight">
                      {editing ? form.fullName || liveProfile.fullName : liveProfile.fullName}
                    </h2>
                    <Badge variant="indigo" className="gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>{roleLabel}</span>
                    </Badge>
                    {liveProfile.person?.code && (
                      <Badge variant="neutral" className="font-mono">
                        {liveProfile.person.code}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    <span className="font-mono font-semibold text-primary">
                      @{liveProfile.username}
                    </span>{' '}
                    • {headline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-surface-subtle border border-border text-heading font-semibold">
                    <Building2 className="w-3.5 h-3.5 text-primary" />
                    <span>{unitName}</span>
                  </span>
                  {liveProfile.createdAt && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-surface-subtle border border-border">
                      <Calendar className="w-3 h-3 text-primary" />
                      <span>Gia nhập VHB: {formatDateVN(liveProfile.createdAt)}</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Thanh 4 Tab Co giãn Đa Thiết bị (Grid 2 cột trên Mobile, 4 cột đều trên Tablet/Desktop – Tuyệt đối KHÔNG có thanh trượt ngang & KHÔNG viền đen focus) */}
              {!editing && (
                <div
                  role="tablist"
                  aria-label="Các mục trong hồ sơ cá nhân"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2.5 pb-2.5 border-b border-border"
                >
                  {[
                    { key: 'about', label: 'Giới thiệu', icon: User },
                    {
                      key: 'works',
                      label: 'Công trình & Giờ NCKH',
                      icon: BookOpenText,
                      count: research?.totalWorksCount || 0,
                    },
                    {
                      key: 'finance',
                      label: 'Kinh phí & Giải ngân',
                      icon: Wallet,
                      alertCount: finance?.waitingConfirmCount || 0,
                    },
                    { key: 'activity', label: 'Hoạt động gần đây', icon: Activity },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const isActive = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveTab(tab.key)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                          isActive
                            ? 'bg-primary text-white shadow-xs'
                            : 'bg-surface-subtle text-muted-foreground hover:bg-accent-soft hover:text-heading border border-border/70'
                        }`}
                      >
                        <TabIcon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{tab.label}</span>
                        {tab.alertCount > 0 ? (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold shrink-0 ${
                              isActive
                                ? 'bg-amber-400 text-[#141B45]'
                                : 'bg-amber-500 text-white'
                            }`}
                          >
                            {tab.alertCount}
                          </span>
                        ) : tab.count > 0 ? (
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                              isActive
                                ? 'bg-white/20 text-white'
                                : 'bg-accent-soft text-primary'
                            }`}
                          >
                            {tab.count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. VÙNG NỘI DUNG CO GIÃN ĐA THIẾT BỊ */}
            <div className="px-4 sm:px-7 py-4 overflow-y-auto overscroll-contain flex-1 min-h-0 text-xs">
              {editing ? (
                /* ==================== CHẾ ĐỘ CHỈNH SỬA HỒ SƠ KIỂU DISCORD ==================== */
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  {/* Chọn Màu / Gradient Ảnh bìa Banner kiểu Discord */}
                  <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-heading inline-flex items-center gap-1.5">
                        <Palette className="w-3.5 h-3.5 text-primary" />
                        <span>Màu Ảnh bìa Hồ sơ (Banner Theme)</span>
                      </span>
                      {form.avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, avatarUrl: '' }))}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Gỡ ảnh Avatar về chữ viết tắt</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {PROFILE_BANNER_OPTIONS.map((opt) => {
                        const selected = form.bannerPreset === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() =>
                              setForm((p) => ({ ...p, bannerPreset: opt.key }))
                            }
                            title={opt.label}
                            style={{ background: opt.gradient }}
                            className={`h-8 px-3 rounded-xl text-[11px] font-bold text-white inline-flex items-center gap-1.5 transition-transform cursor-pointer ${
                              selected
                                ? 'ring-2 ring-offset-2 ring-primary scale-[1.03]'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}

                      <label
                        title="Chọn màu bìa tùy chỉnh"
                        className={`h-8 px-2.5 rounded-xl border bg-card inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold ${
                          form.bannerPreset === 'custom'
                            ? 'border-primary ring-2 ring-primary/25 text-primary'
                            : 'border-border text-heading'
                        }`}
                      >
                        <input
                          type="color"
                          value={form.bannerCustomColor}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              bannerPreset: 'custom',
                              bannerCustomColor: e.target.value,
                            }))
                          }
                          className="w-4 h-4 rounded border-0 p-0 bg-transparent cursor-pointer"
                        />
                        <span>Màu tự chọn</span>
                      </label>
                    </div>

                    {/* Khung Kéo-Thả tải ảnh Avatar đa phương tiện + Dán link ảnh */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1 items-end">
                      <div className="md:col-span-5">
                        <span className="block text-[13px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          Tải ảnh Avatar từ thiết bị
                        </span>
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => avatarInputRef.current?.click()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              avatarInputRef.current?.click();
                            }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setAvatarDragging(true);
                          }}
                          onDragLeave={() => setAvatarDragging(false)}
                          onDrop={handleAvatarDrop}
                          className={`min-h-11 px-3 py-2 rounded-xl border bg-input flex items-center justify-between gap-2 transition-all cursor-pointer ${
                            avatarDragging
                              ? 'border-primary ring-2 ring-primary/25 bg-accent-soft'
                              : 'border-input-border hover:border-primary/50'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 text-xs text-foreground truncate">
                            <UploadCloud className="w-4 h-4 text-primary shrink-0" />
                            <span className="truncate font-medium">
                              {uploadingAvatar ? 'Đang tải ảnh...' : 'Kéo thả hoặc chọn ảnh'}
                            </span>
                          </span>
                          <span className="px-2 py-0.5 rounded-lg bg-accent-soft text-primary text-[11px] font-bold shrink-0">
                            JPG/PNG/WEBP
                          </span>
                        </div>
                      </div>

                      <div className="md:col-span-7">
                        <Input
                          label="Hoặc dán đường dẫn ảnh đại diện trực tuyến (URL)"
                          placeholder="https://... (Để trống nếu dùng ảnh tải lên từ máy)"
                          value={
                            form.avatarUrl.startsWith('/api/auth/avatar/') ? '' : form.avatarUrl
                          }
                          onChange={(e) =>
                            setForm((p) => ({ ...p, avatarUrl: e.target.value }))
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Thông tin Cá nhân & Tiểu sử */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Họ và tên hiển thị *"
                      required
                      value={form.fullName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, fullName: e.target.value }))
                      }
                    />
                    <Input
                      label="Chức danh / Học hàm – Học vị"
                      placeholder="VD: Tiến sĩ · Giảng viên chính Khoa CNTT"
                      value={form.positionTitle}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, positionTitle: e.target.value }))
                      }
                    />
                  </div>

                  <Textarea
                    label="Giới thiệu bản thân & Hướng nghiên cứu chủ đạo (About Me)"
                    rows={3}
                    value={form.bio}
                    onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                    placeholder="Chia sẻ ngắn gọn về lĩnh vực chuyên môn, hướng nghiên cứu chủ đạo hoặc nhiệm vụ phụ trách..."
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <Input
                      label="Email liên hệ công vụ"
                      type="email"
                      placeholder="ten.gv@vhb.edu.vn"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                    />
                    <Input
                      label="Số điện thoại"
                      placeholder="09xxxxxxxx"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    />
                  </div>

                  {/* Định danh học thuật Quốc tế */}
                  <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border space-y-3">
                    <p className="font-bold text-heading uppercase text-[11px] tracking-wider">
                      Định danh Học thuật Quốc tế (Đồng bộ Hồ sơ Nhân sự)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <Input
                        label="Mã ORCID"
                        placeholder="0000-0002-xxxx-xxxx"
                        value={form.orcid}
                        onChange={(e) => setForm((p) => ({ ...p, orcid: e.target.value }))}
                      />
                      <Input
                        label="Scopus Author ID"
                        placeholder="572xxxxxxxx"
                        value={form.scopusId}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, scopusId: e.target.value }))
                        }
                      />
                      <Input
                        label="Google Scholar URL"
                        placeholder="https://scholar.google.com/..."
                        value={form.googleScholarUrl}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, googleScholarUrl: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  {/* Thông tin Tài khoản Ngân hàng nhận giải ngân kinh phí đề tài */}
                  <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border space-y-3">
                    <p className="font-bold text-heading uppercase text-[11px] tracking-wider">
                      Tài khoản Ngân hàng nhận Giải ngân Kinh phí NCKH
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="Tên Ngân hàng"
                        placeholder="VD: Vietcombank, BIDV, MB Bank..."
                        value={form.bankName}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, bankName: e.target.value }))
                        }
                      />
                      <Input
                        label="Số tài khoản"
                        placeholder="Nhập số tài khoản nhận giải ngân..."
                        value={form.accountNumber}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, accountNumber: e.target.value }))
                        }
                      />
                      <Input
                        label="Chủ tài khoản (In hoa)"
                        placeholder="NGUYEN VAN AN"
                        value={form.accountHolder}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            accountHolder: e.target.value.toUpperCase(),
                          }))
                        }
                      />
                      <Input
                        label="Chi nhánh"
                        placeholder="VD: CN Hòa Bình"
                        value={form.branch}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, branch: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </form>
              ) : workspaceQuery.isLoading ? (
                <div className="py-12 flex justify-center text-primary">
                  <Spinner />
                </div>
              ) : activeTab === 'about' ? (
                /* ==================== TAB 1: GIỚI THIỆU CÁ NHÂN & LIÊN HỆ ==================== */
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                        Giới thiệu &amp; Định hướng chuyên môn
                      </p>
                      {!liveProfile.bio && (
                        <button
                          type="button"
                          onClick={startEditing}
                          className="text-[11px] font-semibold text-primary hover:underline"
                        >
                          + Viết giới thiệu riêng
                        </button>
                      )}
                    </div>
                    <p className="text-[13px] text-foreground leading-relaxed whitespace-pre-line">
                      {bioText}
                    </p>
                  </div>

                  {/* Lưới Thông tin Liên hệ có nút Sao chép nhanh kiểu Discord */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl border border-border bg-card flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-accent-soft text-primary flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10.5px] text-muted-foreground">Email công vụ</p>
                          <p className="font-bold text-heading truncate">
                            {liveProfile.email || 'Chưa cập nhật email'}
                          </p>
                        </div>
                      </div>
                      {liveProfile.email ? (
                        <button
                          type="button"
                          onClick={() => copyText('email', liveProfile.email)}
                          title="Sao chép email"
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                        >
                          {copiedField === 'email' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startEditing}
                          className="text-[11px] font-semibold text-primary hover:underline shrink-0"
                        >
                          Thêm
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl border border-border bg-card flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-accent-soft text-primary flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10.5px] text-muted-foreground">Số điện thoại</p>
                          <p className="font-bold text-heading truncate tabular-nums">
                            {liveProfile.phone || 'Chưa cập nhật SĐT'}
                          </p>
                        </div>
                      </div>
                      {liveProfile.phone ? (
                        <button
                          type="button"
                          onClick={() => copyText('phone', liveProfile.phone)}
                          title="Sao chép SĐT"
                          className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                        >
                          {copiedField === 'phone' ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={startEditing}
                          className="text-[11px] font-semibold text-primary hover:underline shrink-0"
                        >
                          Thêm
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Kết nối Học thuật Quốc tế (Discord Connected Accounts style) */}
                  <div className="p-4 rounded-2xl border border-border bg-card space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground inline-flex items-center gap-1.5">
                        <Globe className="w-3.5 h-3.5 text-primary" />
                        <span>Hồ sơ &amp; Định danh Học thuật Kết nối</span>
                      </p>
                      <button
                        type="button"
                        onClick={startEditing}
                        className="text-[11px] font-semibold text-primary hover:underline"
                      >
                        Liên kết / Cập nhật
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="p-2.5 rounded-xl bg-surface-subtle border border-border">
                        <p className="text-[10.5px] text-muted-foreground">ORCID iD</p>
                        {liveProfile.orcid ? (
                          <a
                            href={`https://orcid.org/${liveProfile.orcid}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono font-bold text-primary hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <span className="truncate">{liveProfile.orcid}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="text-muted-foreground mt-0.5">Chưa liên kết</p>
                        )}
                      </div>

                      <div className="p-2.5 rounded-xl bg-surface-subtle border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Scopus Author ID</p>
                        <p className="font-mono font-bold text-heading mt-0.5 truncate">
                          {liveProfile.scopusId || 'Chưa liên kết'}
                        </p>
                      </div>

                      <div className="p-2.5 rounded-xl bg-surface-subtle border border-border">
                        <p className="text-[10.5px] text-muted-foreground">Google Scholar</p>
                        {liveProfile.googleScholarUrl ? (
                          <a
                            href={liveProfile.googleScholarUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-bold text-primary hover:underline inline-flex items-center gap-1 mt-0.5"
                          >
                            <span>Mở trang Scholar</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="text-muted-foreground mt-0.5">Chưa liên kết</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : activeTab === 'works' ? (
                /* ==================== TAB 2: CÔNG TRÌNH & TIẾN ĐỘ GIỜ NCKH ==================== */
                <div className="space-y-4">
                  {liveProfile.role === 'student' ? (
                    <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-heading">
                          Đề tài NCKH Sinh viên &amp; Bài báo tham gia
                        </p>
                        <p className="text-muted-foreground mt-0.5">
                          Theo dõi đề tài của nhóm, xác nhận kinh phí hỗ trợ và các bài báo đồng tác giả.
                        </p>
                      </div>
                      <Badge variant="indigo">
                        {(research?.studentProjects?.length || 0) + (research?.publications?.length || 0)} hồ sơ
                      </Badge>
                    </div>
                  ) : research?.hasLinkedPerson ? (
                    <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[10.5px] font-bold uppercase tracking-wider text-primary">
                            Định mức Giờ NCKH Năm học {research.academicYear}
                          </p>
                          <p className="text-base font-extrabold text-heading tabular-nums mt-0.5">
                            {research.achievedHours} giờ đạt / {research.quotaHours} giờ chuẩn (
                            {research.quotaPct}%)
                          </p>
                        </div>
                        <Badge
                          variant={research.achievedHours >= research.quotaHours ? 'success' : 'warning'}
                        >
                          {research.achievedPoints} điểm KHCN · {research.convertedProductsCount} SP đã chốt
                        </Badge>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-muted overflow-hidden">
                        <div
                          style={{ width: `${Math.min(100, research.quotaPct)}%` }}
                          className={`h-full rounded-full transition-all ${
                            research.achievedHours >= research.quotaHours
                              ? 'bg-emerald-500'
                              : 'bg-primary'
                          }`}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="p-3.5 rounded-2xl bg-surface-subtle border border-border flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-heading">
                          Hồ sơ KHCN đang phụ trách &amp; khởi tạo trên hệ thống
                        </p>
                        <p className="text-muted-foreground mt-0.5">
                          Nhấn vào bất kỳ hồ sơ nào bên dưới để chuyển nhanh tới phân hệ quản lý.
                        </p>
                      </div>
                      <Badge variant="indigo">{research?.totalWorksCount || 0} hồ sơ</Badge>
                    </div>
                  )}

                  {/* Lưới chỉ số sản phẩm theo đúng quyền vai trò */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(liveProfile.role === 'student'
                      ? [
                          {
                            label: 'Đề tài NCKH SV',
                            val: research?.studentProjects?.length || 0,
                            path: '/nckh-sinh-vien',
                            icon: Award,
                          },
                          {
                            label: 'Đợt giải ngân SV',
                            val: finance?.installmentCount || 0,
                            path: '/nckh-sinh-vien?type=disbursements',
                            icon: Wallet,
                          },
                          {
                            label: 'Bài báo & Kỷ yếu',
                            val: research?.publications?.length || 0,
                            path: '/cong-bo',
                            icon: BookOpenText,
                          },
                          {
                            label: 'Thông báo KHCN',
                            val: 'M10',
                            path: '/van-ban',
                            icon: Sparkles,
                          },
                        ]
                      : [
                          {
                            label: 'Đề tài KHCN',
                            val: research?.projects?.length || 0,
                            path: '/de-tai',
                            icon: FolderKanban,
                          },
                          {
                            label: 'Đề tài SV / HD',
                            val: research?.studentProjects?.length || 0,
                            path: '/nckh-sinh-vien',
                            icon: Award,
                          },
                          {
                            label: 'Công bố KH',
                            val: research?.publications?.length || 0,
                            path: '/cong-bo',
                            icon: BookOpenText,
                          },
                          {
                            label: 'Giáo trình & Sách',
                            val: research?.materials?.length || 0,
                            path: '/tai-lieu-giang-day',
                            icon: Sparkles,
                          },
                        ]
                    ).map((box) => {
                      const BoxIcon = box.icon;
                      return (
                        <button
                          key={box.label}
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigate?.(box.path);
                          }}
                          className="p-3 rounded-xl border border-border bg-card hover:border-primary/45 text-left transition-all cursor-pointer group"
                        >
                          <div className="flex items-center justify-between">
                            <BoxIcon className="w-4 h-4 text-primary" />
                            <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                          </div>
                          <p className="text-base font-extrabold text-heading tabular-nums mt-1.5">
                            {box.val}
                          </p>
                          <p className="text-[11px] text-muted-foreground">{box.label}</p>
                        </button>
                      );
                    })}
                  </div>

                  {/* Danh sách công trình tiêu biểu (Lưới 2 cột trên màn hình rộng để không phải cuộn dài) */}
                  {research?.totalWorksCount === 0 ? (
                    <div className="py-7 text-center rounded-2xl border border-dashed border-border text-muted-foreground">
                      Chưa có đề tài hoặc công trình khoa học nào gắn với hồ sơ này.
                    </div>
                  ) : (
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {(research?.projects || []).slice(0, 4).map((p) => (
                        <li
                          key={p._id}
                          onClick={() => {
                            onClose();
                            onNavigate?.(`/de-tai?q=${encodeURIComponent(p.code)}`);
                          }}
                          className="px-3.5 py-2.5 rounded-2xl border border-border bg-card hover:bg-surface-subtle hover:border-primary/40 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-primary">{p.code}</span>
                            <p className="font-semibold text-heading truncate mt-0.5">
                              {p.titleVi}
                            </p>
                          </div>
                          <StatusBadge status={p.status} />
                        </li>
                      ))}
                      {(research?.publications || []).slice(0, 4).map((pub) => (
                        <li
                          key={pub._id}
                          onClick={() => {
                            onClose();
                            onNavigate?.(`/cong-bo?q=${encodeURIComponent(pub.code)}`);
                          }}
                          className="px-3.5 py-2.5 rounded-2xl border border-border bg-card hover:bg-surface-subtle hover:border-primary/40 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-primary">{pub.code}</span>
                            <p className="font-semibold text-heading truncate mt-0.5">
                              {pub.title}
                            </p>
                          </div>
                          <Badge variant="neutral">{pub.publishYear}</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : activeTab === 'finance' ? (
                /* ==================== TAB 3: TÀI KHOẢN NGÂN HÀNG & XÁC NHẬN GIẢI NGÂN 2 PHÍA ==================== */
                <div className="space-y-4">
                  {/* Thẻ Ngân hàng nhận kinh phí NCKH */}
                  <div className="p-4 rounded-2xl bg-surface-subtle border border-border flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-accent-soft text-primary flex items-center justify-center shrink-0">
                        <CreditCard className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                          Tài khoản nhận Giải ngân Kinh phí NCKH
                        </p>
                        {liveProfile.bankInfo?.accountNumber ? (
                          <>
                            <p className="text-sm font-extrabold text-heading mt-0.5">
                              {liveProfile.bankInfo.bankName || 'Ngân hàng'} ·{' '}
                              <span className="font-mono text-primary">
                                {liveProfile.bankInfo.accountNumber}
                              </span>
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              Chủ TK: <strong>{liveProfile.bankInfo.accountHolder}</strong>
                              {liveProfile.bankInfo.branch
                                ? ` · ${liveProfile.bankInfo.branch}`
                                : ''}
                            </p>
                          </>
                        ) : (
                          <p className="text-muted-foreground mt-0.5">
                            Chưa khai báo số tài khoản ngân hàng để đối chiếu chuyển khoản kinh phí đề tài.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {liveProfile.bankInfo?.accountNumber && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={copiedField === 'bank' ? Check : Copy}
                          onClick={() =>
                            copyText('bank', liveProfile.bankInfo.accountNumber)
                          }
                        >
                          Sao chép STK
                        </Button>
                      )}
                      <Button variant="secondary" size="sm" onClick={startEditing}>
                        {liveProfile.bankInfo?.accountNumber ? 'Đổi TK' : 'Khai báo TK'}
                      </Button>
                    </div>
                  </div>

                  {/* Danh sách các đợt giải ngân chờ xác nhận / đã nhận */}
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-heading uppercase text-[11px] tracking-wider">
                      Đợt giải ngân liên quan ({finance?.items?.length || 0})
                    </p>
                    <Badge variant="success" className="tabular-nums">
                      Đã xác nhận 2 phía: {formatCurrencyVND(finance?.totalConfirmedReceived || 0)}
                    </Badge>
                  </div>

                  {(finance?.items || []).length === 0 ? (
                    <div className="py-8 text-center rounded-2xl border border-dashed border-border text-muted-foreground">
                      Chưa có đợt giải ngân kinh phí nào cần xử lý.
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {finance.items.map((item) => {
                        const meta =
                          DISBURSEMENT_STATUS_META[item.status] ||
                          DISBURSEMENT_STATUS_META.cho_duyet;
                        const pidStr = liveProfile.personId ? String(liveProfile.personId) : '';
                        const isDirectRecipient =
                          (pidStr &&
                            ((item.participantPersonIds || []).some((x) => String(x) === pidStr) ||
                              String(item.recipientPersonId || '') === pidStr)) ||
                          item.recipientName === liveProfile.fullName;
                        const canConfirmHere =
                          item.status === 'cho_xac_nhan' &&
                          (isDirectRecipient || liveProfile.role === 'admin');
                        const targetDisbPath =
                          item.refModule === 'M05'
                            ? '/nckh-sinh-vien?type=disbursements'
                            : '/de-tai?cat=disbursements';

                        return (
                          <li
                            key={item._id}
                            className={`p-3.5 rounded-2xl border bg-card flex flex-wrap items-center justify-between gap-3 ${
                              canConfirmHere ? 'border-amber-300 dark:border-amber-500/40' : 'border-border'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-primary">
                                  {item.projectCode}
                                </span>
                                <Badge variant={meta.variant}>{meta.shortLabel}</Badge>
                              </div>
                              <p className="font-bold text-heading">{item.installmentLabel}</p>
                              <p className="text-[11px] text-muted-foreground truncate max-w-sm">
                                Người nhận: <strong>{item.recipientName}</strong> · {item.projectTitle}
                              </p>
                            </div>

                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right tabular-nums">
                                <p className="text-sm font-extrabold text-primary">
                                  {formatCurrencyVND(item.amount)}
                                </p>
                                <p className="text-[10.5px] text-muted-foreground">
                                  {item.percentOfBudget}% kinh phí
                                </p>
                              </div>

                              {canConfirmHere ? (
                                <Button
                                  size="sm"
                                  leftIcon={CheckCheck}
                                  loading={confirmingDisbursementId === item._id}
                                  onClick={() => handleQuickConfirmReceipt(item)}
                                >
                                  {isDirectRecipient ? 'Xác nhận đã nhận' : 'Đối soát đã nhận'}
                                </Button>
                              ) : (
                                (item.status === 'cho_duyet' || item.status === 'da_duyet') &&
                                (liveProfile.role === 'admin' || liveProfile.role === 'staff') && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => {
                                      onClose();
                                      onNavigate?.(targetDisbPath);
                                    }}
                                  >
                                    Xử lý đơn
                                  </Button>
                                )
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : (
                /* ==================== TAB 4: NHẬT KÝ HOẠT ĐỘNG CÁ NHÂN ==================== */
                <div className="space-y-3">
                  {(activities?.items || []).length === 0 ? (
                    <div className="py-8 text-center rounded-2xl border border-dashed border-border text-muted-foreground">
                      Chưa ghi nhận hoạt động nào của bạn trên hệ thống.
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-border bg-card overflow-hidden">
                      <ul className="divide-y divide-border">
                        {activities.items.map((act) => (
                          <li
                            key={act._id}
                            className="px-3.5 py-2.5 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="indigo">
                                  {formatModuleLabel(act.module)}
                                </Badge>
                                <span className="font-semibold text-heading line-clamp-1">
                                  {sanitizeUserFacingText(act.summary)}
                                </span>
                              </div>
                              {act.targetCode && (
                                <p className="text-[11px] text-muted-foreground">
                                  Đối tượng: <span className="font-medium">{formatAuditTargetCode(act.targetCode)}</span>
                                </p>
                              )}
                            </div>
                            <span className="text-[10.5px] font-mono text-muted-foreground shrink-0">
                              {formatDateTimeVN(act.createdAt)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <Pagination
                        compact
                        page={activities.meta?.page || activityPage}
                        limit={activities.meta?.limit || 6}
                        total={activities.meta?.total || 0}
                        onPageChange={setActivityPage}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <ScientificCvModal
        personId={liveProfile.personId}
        open={cvOpen}
        onClose={() => setCvOpen(false)}
      />

      <MediaPreviewModal
        open={previewAvatarOpen && showAvatarImg}
        onClose={() => setPreviewAvatarOpen(false)}
        media={
          showAvatarImg
            ? {
                title: `Ảnh đại diện – ${liveProfile.fullName}`,
                fileName: `${liveProfile.username}-avatar.png`,
                url: displayAvatarUrl,
                kind: 'image',
                subtitle: `${roleLabel} · ${unitName}`,
              }
            : null
        }
      />
    </>
  );
}

/**
 * 2. Hộp thoại Phiên Làm việc, Thiết bị & Trạng thái Máy chủ
 */
export function SessionDeviceModal({ open, onClose, onNavigateStorage, onLogout }) {
  const { user, isAdmin } = useAuthStore();
  const device = parseBrowserDevice();

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Phiên Đăng nhập, Thiết bị & Hạ tầng"
      description="Kiểm tra an toàn phiên làm việc hiện tại và trạng thái dịch vụ lưu trữ NCKH VHB."
      footer={
        <div className="w-full flex items-center justify-between gap-2">
          {isAdmin() ? (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Server}
              onClick={() => {
                onClose();
                onNavigateStorage();
              }}
            >
              Mở Quản lý Lưu trữ &amp; Backup 00:00
            </Button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onLogout}>
              Đăng xuất phiên này
            </Button>
            <Button size="sm" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 text-xs">
        <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-400/25 dark:bg-emerald-500/12 flex items-start gap-3">
          <MonitorCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="font-bold text-heading">
                {device.browser} trên {device.os}
              </span>
              <Badge variant="success">Thiết bị hiện tại</Badge>
            </div>
            <p className="text-muted-foreground">
              Tài khoản: <strong className="text-foreground">{user?.username}</strong> · Cơ chế bảo
              mật: <code className="font-mono text-primary">HttpOnly JWT Cookie (8h)</code>
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-border bg-surface-subtle space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <span>Chống brute-force &amp; Rate Limiting</span>
            </span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Đang bảo vệ
            </span>
          </div>
          {['admin', 'staff'].includes(user?.role) && (
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-primary" />
                <span>Cronjob Sao lưu CSDL tự động</span>
              </span>
              <span className="font-semibold text-foreground tabular-nums">
                00:00 hằng đêm (Giữ 5 bản Gzip)
              </span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
