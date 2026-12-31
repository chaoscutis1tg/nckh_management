import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  HardDrive,
  Lock,
  Mail,
  RefreshCw,
  Save,
  Send,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Input,
  PasswordInput,
  Select,
  Spinner,
  Textarea,
} from '../../../components/index.js';
import { formatDateTimeVN, formatFileSize } from '../../../lib/formatters.js';
import { toast } from '../../../stores/toast.store.js';
import { systemAdminApi } from '../api/systemAdmin.api.js';

function formatUptime(seconds = 0) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (days > 0) return `${days} ngày ${hours} giờ ${mins} phút`;
  if (hours > 0) return `${hours} giờ ${mins} phút`;
  if (mins > 0) return `${mins} phút ${secs} giây`;
  return `${secs} giây`;
}

/**
 * 1. Bảng Quản trị Cấu hình Hệ thống Động (lưu trực tiếp trong MongoDB, áp dụng tức thì không cần khởi động lại Server).
 */
export function SystemSettingsPanel() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [testingEmail, setTestingEmail] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['system', 'db-settings'],
    queryFn: systemAdminApi.getSystemSettings,
  });

  useEffect(() => {
    if (settingsQuery.data?.data) {
      const d = settingsQuery.data.data;
      setForm({
        systemName: d.systemName || 'VHB IRIS',
        publicBaseUrl: d.publicBaseUrl || 'https://vhbiris.io.vn',
        schoolName: d.schoolName || '',
        departmentName: d.departmentName || '',
        contactEmail: d.contactEmail || '',
        contactPhone: d.contactPhone || '',
        currentAcademicYear: d.currentAcademicYear || '2026-2027',
        announcementEnabled: Boolean(d.announcementEnabled),
        announcementTitle: d.announcementTitle || '',
        announcementMessage: d.announcementMessage || '',
        announcementVariant: d.announcementVariant || 'info',
        maintenanceMode: Boolean(d.maintenanceMode),
        maintenanceMessage: d.maintenanceMessage || '',
        showDemoAccountsOnLogin: Boolean(d.showDemoAccountsOnLogin),
        maxFailedLoginAttempts: Number(d.maxFailedLoginAttempts) || 5,
        lockoutDurationMinutes: Number(d.lockoutDurationMinutes) || 15,
        sessionDurationHours: Number(d.sessionDurationHours) || 8,
        deadlineWarningDays: Number(d.deadlineWarningDays) || 30,
        maxUploadMb: Number(d.maxUploadMb) || 25,
        backupCronEnabled: Boolean(d.backupCronEnabled),
        backupMaxFiles: Number(d.backupMaxFiles) || 5,
        proposalWindowEnabled: d.proposalWindowEnabled !== false,
        proposalWindowName:
          d.proposalWindowName ||
          `Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học ${d.currentAcademicYear || '2026-2027'}`,
        proposalOpenAt: d.proposalOpenAt
          ? new Date(new Date(d.proposalOpenAt).getTime() - new Date(d.proposalOpenAt).getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 16)
          : '',
        proposalDeadlineAt: d.proposalDeadlineAt
          ? new Date(new Date(d.proposalDeadlineAt).getTime() - new Date(d.proposalDeadlineAt).getTimezoneOffset() * 60000)
              .toISOString()
              .slice(0, 16)
          : '',
        proposalAllowLateSubmission: Boolean(d.proposalAllowLateSubmission),
        proposalClosedNote: d.proposalClosedNote || '',
        smtpHost: d.smtpHost || '',
        smtpPort: Number(d.smtpPort) || 587,
        smtpSecure: Boolean(d.smtpSecure),
        smtpUser: d.smtpUser || '',
        smtpPass: d.smtpPass || '',
        smtpFrom: d.smtpFrom || '',
      });
      setTestEmailAddr((prev) => prev || d.contactEmail || 'qlkh@vhb.edu.vn');
    }
  }, [settingsQuery.data]);

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payloadToSave = {
        ...form,
        proposalOpenAt: form.proposalOpenAt ? new Date(form.proposalOpenAt).toISOString() : null,
        proposalDeadlineAt: form.proposalDeadlineAt
          ? new Date(form.proposalDeadlineAt).toISOString()
          : null,
      };
      const res = await systemAdminApi.updateSystemSettings(payloadToSave);
      toast.success(res.message || 'Đã lưu Cấu hình Hệ thống vào Cơ sở dữ liệu.');
      queryClient.invalidateQueries({ queryKey: ['system', 'db-settings'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'health-monitor'] });
      queryClient.invalidateQueries({ queryKey: ['public-config'] });
    } catch (err) {
      toast.error(err.message || 'Không thể lưu cấu hình hệ thống.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestEmail = async () => {
    setTestingEmail(true);
    try {
      const res = await systemAdminApi.sendTestSystemEmail(testEmailAddr);
      toast.success(res.message);
      queryClient.invalidateQueries({ queryKey: ['system', 'health-monitor'] });
    } catch (err) {
      toast.error(err.message || 'Lỗi gửi email kiểm thử.');
    } finally {
      setTestingEmail(false);
    }
  };

  if (settingsQuery.isLoading || !form) {
    return (
      <Card className="p-10 flex items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner />
        <span>Đang tải cấu hình hệ thống từ Cơ sở dữ liệu...</span>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Thanh hành động lưu nhanh */}
      <Card className="p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 border-primary/25 bg-gradient-to-r from-accent-soft/70 via-card to-card">
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-heading">
            Cấu hình Vận hành Động trong Cơ sở dữ liệu (Áp dụng tức thì)
          </p>
          <p className="text-xs text-muted-foreground">
            Mọi thay đổi về thông báo toàn trường, ngưỡng cảnh báo hạn, chế độ bảo trì, lịch sao lưu 00:00 và SMTP có hiệu lực ngay mà không cần khởi động lại máy chủ.
          </p>
        </div>
        <Button type="submit" leftIcon={Save} loading={saving}>
          Lưu &amp; Áp dụng Cấu hình
        </Button>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* KHỐI 1: THÔNG BÁO GHIM TOÀN TRƯỜNG & CHẾ ĐỘ BẢO TRÌ */}
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-heading">
                Thông báo Ghim Toàn Trường &amp; Chế độ Bảo trì
              </h3>
            </div>
            <Badge variant={form.announcementEnabled ? 'success' : 'neutral'}>
              {form.announcementEnabled ? 'Đang phát thông báo' : 'Đang tắt'}
            </Badge>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border cursor-pointer">
            <input
              type="checkbox"
              checked={form.announcementEnabled}
              onChange={(e) =>
                setForm((p) => ({ ...p, announcementEnabled: e.target.checked }))
              }
              className="mt-0.5 rounded border-border text-primary"
            />
            <div className="text-xs">
              <p className="font-bold text-heading">
                Bật Thanh Thông báo Ghim nổi bật cho toàn bộ người dùng
              </p>
              <p className="text-muted-foreground mt-0.5">
                Hiển thị đồng thời trên dải thông báo đầu màn hình và ghim trên đỉnh Trung tâm Thông báo để Giảng viên &amp; Sinh viên không bao giờ bỏ lỡ đợt nộp hồ sơ.
              </p>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Tiêu đề thông báo toàn trường"
                value={form.announcementTitle}
                onChange={(e) =>
                  setForm((p) => ({ ...p, announcementTitle: e.target.value }))
                }
                placeholder="VD: Thông báo hạn nộp thuyết minh đề tài NCKH đợt 2..."
              />
            </div>
            <Select
              label="Mức độ hiển thị"
              value={form.announcementVariant}
              onChange={(e) =>
                setForm((p) => ({ ...p, announcementVariant: e.target.value }))
              }
              options={[
                { value: 'info', label: 'Thông tin chung (Xanh)' },
                { value: 'warning', label: 'Lưu ý quan trọng (Vàng)' },
                { value: 'urgent', label: 'Khẩn cấp / Hạn chót (Đỏ)' },
              ]}
            />
          </div>

          <Textarea
            label="Nội dung thông báo chi tiết"
            rows={2}
            value={form.announcementMessage}
            onChange={(e) =>
              setForm((p) => ({ ...p, announcementMessage: e.target.value }))
            }
          />

          <div className="pt-2 border-t border-border space-y-3">
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/60 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/30 cursor-pointer">
              <input
                type="checkbox"
                checked={form.maintenanceMode}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maintenanceMode: e.target.checked }))
                }
                className="mt-0.5 rounded border-border text-primary"
              />
              <div className="text-xs">
                <p className="font-bold text-amber-900 dark:text-amber-200">
                  Bật Chế độ Tạm khóa Bảo trì Hệ thống (Chỉ Admin được đăng nhập)
                </p>
                <p className="text-amber-800/85 dark:text-amber-300/85 mt-0.5">
                  Dùng khi đang chốt sổ giờ NCKH cuối năm hoặc nâng cấp dữ liệu lớn.
                </p>
              </div>
            </label>
            {form.maintenanceMode && (
              <Input
                label="Lời nhắn hiển thị trên màn hình bảo trì"
                value={form.maintenanceMessage}
                onChange={(e) =>
                  setForm((p) => ({ ...p, maintenanceMessage: e.target.value }))
                }
              />
            )}
          </div>
        </Card>

        {/* KHỐI 2: BẢO MẬT ĐĂNG NHẬP, CẢNH BÁO SỚM & SAO LƯU 00:00 */}
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-heading">
                Bảo mật Đăng nhập, Ngưỡng Cảnh báo Hạn &amp; Sao lưu 00:00
              </h3>
            </div>
            <Badge variant={form.showDemoAccountsOnLogin ? 'warning' : 'success'}>
              {form.showDemoAccountsOnLogin ? 'Đang hiện TK trải nghiệm' : 'Chế độ Production sạch'}
            </Badge>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border cursor-pointer">
            <input
              type="checkbox"
              checked={form.showDemoAccountsOnLogin}
              onChange={(e) =>
                setForm((p) => ({ ...p, showDemoAccountsOnLogin: e.target.checked }))
              }
              className="mt-0.5 rounded border-border text-primary"
            />
            <div className="text-xs">
              <p className="font-bold text-heading">
                Hiển thị hộp gợi ý “Tài khoản trải nghiệm 5 vai trò” trên trang Đăng nhập
              </p>
              <p className="text-muted-foreground mt-0.5">
                Bật khi demo / nghiệm thu phần mềm; <strong>bỏ tích</strong> ngay khi mở tên miền công khai trên Internet cho giảng viên và sinh viên thật sử dụng.
              </p>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Số lần nhập sai MK tối đa"
              type="number"
              min={3}
              max={15}
              value={form.maxFailedLoginAttempts}
              onChange={(e) =>
                setForm((p) => ({ ...p, maxFailedLoginAttempts: Number(e.target.value) }))
              }
            />
            <Input
              label="Thời gian khóa tạm (Phút)"
              type="number"
              min={1}
              max={120}
              value={form.lockoutDurationMinutes}
              onChange={(e) =>
                setForm((p) => ({ ...p, lockoutDurationMinutes: Number(e.target.value) }))
              }
            />
            <Input
              label="Thời hạn phiên JWT (Giờ)"
              type="number"
              min={1}
              max={72}
              value={form.sessionDurationHours}
              onChange={(e) =>
                setForm((p) => ({ ...p, sessionDurationHours: Number(e.target.value) }))
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Cảnh báo trước hạn NT (Ngày)"
              type="number"
              min={3}
              max={180}
              value={form.deadlineWarningDays}
              onChange={(e) =>
                setForm((p) => ({ ...p, deadlineWarningDays: Number(e.target.value) }))
              }
            />
            <Input
              label="Giới hạn tệp tải lên (MB)"
              type="number"
              min={1}
              max={50}
              value={form.maxUploadMb}
              onChange={(e) =>
                setForm((p) => ({ ...p, maxUploadMb: Number(e.target.value) }))
              }
            />
            <Input
              label="Số bản Backup giữ xoay vòng"
              type="number"
              min={1}
              max={30}
              value={form.backupMaxFiles}
              onChange={(e) =>
                setForm((p) => ({ ...p, backupMaxFiles: Number(e.target.value) }))
              }
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={form.backupCronEnabled}
              onChange={(e) =>
                setForm((p) => ({ ...p, backupCronEnabled: e.target.checked }))
              }
              className="rounded border-border text-primary"
            />
            <span className="font-semibold text-heading">
              Kích hoạt lịch tự động sao lưu CSDL hằng đêm lúc 00:00 (Múi giờ Việt Nam GMT+7)
            </span>
          </label>
        </Card>

        {/* KHỐI 3: QUẢN LÝ ĐỢT MỞ / ĐÓNG CỔNG ĐĂNG KÝ ĐỀ TÀI TRỰC TUYẾN THEO THỜI HẠN */}
        <Card className="p-4 sm:p-5 space-y-4 xl:col-span-2 border-primary/20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-heading">
                Quản lý Đợt Mở / Đóng Cổng Đăng ký Thuyết minh Đề tài Trực tuyến
              </h3>
            </div>
            <Badge variant={form.proposalWindowEnabled ? 'success' : 'danger'}>
              {form.proposalWindowEnabled ? 'Đang mở cổng nhận hồ sơ' : 'Đang khóa cổng nhận hồ sơ'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={form.proposalWindowEnabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, proposalWindowEnabled: e.target.checked }))
                }
                className="mt-0.5 rounded border-border text-primary"
              />
              <div className="text-xs">
                <p className="font-bold text-heading">
                  Cho phép Giảng viên &amp; Sinh viên nộp thuyết minh đề xuất trực tuyến
                </p>
                <p className="text-muted-foreground mt-0.5">
                  Khi bỏ tích (hoặc khi quá hạn chót bên dưới), hệ thống tự động khóa nút gửi đề xuất mới và hiển thị thông báo hết hạn rõ ràng.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-surface-subtle border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={form.proposalAllowLateSubmission}
                onChange={(e) =>
                  setForm((p) => ({ ...p, proposalAllowLateSubmission: e.target.checked }))
                }
                className="mt-0.5 rounded border-border text-primary"
              />
              <div className="text-xs">
                <p className="font-bold text-heading">
                  Cho phép nộp bổ sung sau hạn chót (Tự động gắn nhãn “Nộp bổ sung sau hạn”)
                </p>
                <p className="text-muted-foreground mt-0.5">
                  Hữu ích trong thời gian gia hạn ngắn cho các Khoa; nếu tắt, hệ thống khóa cứng ngay khi qua mốc Hạn chót.
                </p>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Input
              label="Tên đợt nhận hồ sơ hiển thị toàn trường"
              value={form.proposalWindowName}
              onChange={(e) =>
                setForm((p) => ({ ...p, proposalWindowName: e.target.value }))
              }
              placeholder="VD: Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH 2026–2027"
            />
            <Input
              label="Thời điểm bắt đầu mở cổng (Tùy chọn)"
              type="datetime-local"
              value={form.proposalOpenAt}
              onChange={(e) =>
                setForm((p) => ({ ...p, proposalOpenAt: e.target.value }))
              }
            />
            <Input
              label="Hạn chót nhận thuyết minh (Đếm ngược tự động)"
              type="datetime-local"
              value={form.proposalDeadlineAt}
              onChange={(e) =>
                setForm((p) => ({ ...p, proposalDeadlineAt: e.target.value }))
              }
            />
          </div>

          <Input
            label="Thông báo hiển thị khi cổng đóng hoặc hết hạn nộp"
            value={form.proposalClosedNote}
            onChange={(e) =>
              setForm((p) => ({ ...p, proposalClosedNote: e.target.value }))
            }
            placeholder="VD: Đợt tiếp nhận thuyết minh trực tuyến đã kết thúc..."
          />
        </Card>

        {/* KHỐI 3.5: THÔNG TIN ĐỊNH DANH VHB IRIS, TÊN MIỀN & ĐƠN VỊ CHỦ QUẢN */}
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-heading">
                Định danh VHB IRIS, Tên miền &amp; Đơn vị Chủ quản
              </h3>
            </div>
            <Badge variant="indigo">
              {String(form.publicBaseUrl || 'https://vhbiris.io.vn').replace(/^https?:\/\//i, '')}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Input
              label="Tên định danh Hệ thống"
              value={form.systemName}
              onChange={(e) => setForm((p) => ({ ...p, systemName: e.target.value }))}
              placeholder="VHB IRIS"
            />
            <Input
              label="Tên miền công khai chính thức (HTTPS)"
              value={form.publicBaseUrl}
              onChange={(e) => setForm((p) => ({ ...p, publicBaseUrl: e.target.value }))}
              placeholder="https://vhbiris.io.vn"
            />
            <Input
              label="Tên Cơ sở Giáo dục Đại học"
              value={form.schoolName}
              onChange={(e) => setForm((p) => ({ ...p, schoolName: e.target.value }))}
            />
            <Input
              label="Đơn vị Thường trực Quản lý KHCN"
              value={form.departmentName}
              onChange={(e) => setForm((p) => ({ ...p, departmentName: e.target.value }))}
            />
            <Input
              label="Email hỗ trợ chính thức"
              value={form.contactEmail}
              onChange={(e) => setForm((p) => ({ ...p, contactEmail: e.target.value }))}
            />
            <Input
              label="Điện thoại liên hệ"
              value={form.contactPhone}
              onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
            />
            <Select
              label="Năm học điều hành hiện hành"
              value={form.currentAcademicYear}
              onChange={(e) =>
                setForm((p) => ({ ...p, currentAcademicYear: e.target.value }))
              }
              options={[
                { value: '2025-2026', label: 'Năm học 2025–2026' },
                { value: '2026-2027', label: 'Năm học 2026–2027' },
                { value: '2027-2028', label: 'Năm học 2027–2028' },
              ]}
            />
          </div>
        </Card>

        {/* KHỐI 4: CẤU HÌNH MÁY CHỦ GỬI EMAIL NHẮC VIỆC TỰ ĐỘNG (SMTP) */}
        <Card className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-primary" />
              <h3 className="text-sm font-bold text-heading">
                Cấu hình Máy chủ Email Nhắc hạn &amp; Giải ngân (SMTP)
              </h3>
            </div>
            <Badge variant={form.smtpHost.trim() ? 'success' : 'indigo'}>
              {form.smtpHost.trim() ? 'SMTP Thực tế' : 'Chế độ Mô phỏng An toàn'}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <Input
                label="Máy chủ SMTP (Host)"
                placeholder="VD: smtp.gmail.com (Để trống = Mô phỏng nội bộ)"
                value={form.smtpHost}
                onChange={(e) => setForm((p) => ({ ...p, smtpHost: e.target.value }))}
              />
            </div>
            <Input
              label="Cổng (Port)"
              type="number"
              value={form.smtpPort}
              onChange={(e) =>
                setForm((p) => ({ ...p, smtpPort: Number(e.target.value) || 587 }))
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Tài khoản SMTP (Username / Email)"
              placeholder="qlkh@vhb.edu.vn"
              value={form.smtpUser}
              onChange={(e) => setForm((p) => ({ ...p, smtpUser: e.target.value }))}
            />
            <PasswordInput
              label="Mật khẩu ứng dụng (App Password)"
              placeholder="Giữ nguyên nếu không đổi"
              value={form.smtpPass}
              onChange={(e) => setForm((p) => ({ ...p, smtpPass: e.target.value }))}
            />
          </div>

          <Input
            label="Địa chỉ Hiển thị Người gửi (From)"
            value={form.smtpFrom}
            onChange={(e) => setForm((p) => ({ ...p, smtpFrom: e.target.value }))}
          />

          <div className="pt-2 border-t border-border flex flex-col sm:flex-row sm:items-end gap-2.5">
            <div className="flex-1">
              <Input
                label="Kiểm thử gửi Email ngay tới địa chỉ"
                value={testEmailAddr}
                onChange={(e) => setTestEmailAddr(e.target.value)}
                placeholder="Nhập email nhận thư kiểm thử..."
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              leftIcon={Send}
              loading={testingEmail}
              onClick={handleSendTestEmail}
            >
              Gửi thư kiểm thử
            </Button>
          </div>
        </Card>
      </div>
    </form>
  );
}

/**
 * 2. Bảng Giám sát Sức khỏe Hệ thống Thời gian thực (Real-time System Health & Diagnostics Monitor).
 */
export function SystemHealthMonitorPanel() {
  const [autoRefresh, setAutoRefresh] = useState(true);

  const healthQuery = useQuery({
    queryKey: ['system', 'health-monitor'],
    queryFn: systemAdminApi.getHealthMonitor,
    refetchInterval: autoRefresh ? 15_000 : false,
  });

  const data = healthQuery.data?.data;

  if (healthQuery.isLoading && !data) {
    return (
      <Card className="p-10 flex items-center justify-center gap-3 text-sm text-muted-foreground">
        <Spinner />
        <span>Đang thu thập thông số sức khỏe máy chủ, cơ sở dữ liệu và dịch vụ nền...</span>
      </Card>
    );
  }

  const statusMeta =
    data?.overallStatus === 'healthy'
      ? {
          label: 'Hệ thống Hoạt động Ổn định',
          badgeVariant: 'success',
          accentClass: 'from-emerald-600 to-teal-600',
        }
      : data?.overallStatus === 'degraded'
        ? {
            label: 'Cần Chú ý Tối ưu Vận hành',
            badgeVariant: 'warning',
            accentClass: 'from-amber-500 to-orange-600',
          }
        : {
            label: 'Cảnh báo Sự cố Hạ tầng',
            badgeVariant: 'danger',
            accentClass: 'from-rose-600 to-red-700',
          };

  const envInfo = data?.environment || {};
  const resInfo = data?.resources || {};
  const dbInfo = data?.database || {};
  const services = data?.services || [];

  return (
    <div className="space-y-4">
      {/* Khối Hero Điểm sức khỏe tổng thể & Chế độ Live 15s */}
      <Card className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div
            className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${statusMeta.accentClass} text-white flex flex-col items-center justify-center shrink-0 shadow-md`}
          >
            <span className="text-xl font-extrabold font-mono tabular-nums leading-none">
              {data?.healthScore ?? 100}
            </span>
            <span className="text-[10px] font-semibold opacity-90 mt-0.5">/ 100</span>
          </div>

          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-heading">{statusMeta.label}</h3>
              <Badge variant={statusMeta.badgeVariant}>
                Độ trễ CSDL: {dbInfo.pingMs !== null ? `${dbInfo.pingMs} ms` : '—'}
              </Badge>
              <Badge variant="indigo">
                {envInfo.systemName || 'VHB IRIS'} · {envInfo.publicDomain || 'vhbiris.io.vn'}
              </Badge>
              {envInfo.maintenanceMode && (
                <Badge variant="warning">Đang bật Chế độ Bảo trì</Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Máy chủ: <strong className="text-foreground">{envInfo.hostname}</strong> ·{' '}
              {envInfo.platform} · Node <strong className="font-mono">{envInfo.nodeVersion}</strong>{' '}
              · Uptime tiến trình:{' '}
              <strong className="text-primary">{formatUptime(envInfo.uptimeSeconds)}</strong>
            </p>
            <p className="text-[11px] text-muted-foreground">
              Cập nhật lần cuối: {formatDateTimeVN(data?.checkedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-subtle border border-border text-xs font-semibold text-heading cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-border text-primary"
            />
            <span>Tự động đo mỗi 15 giây</span>
          </label>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={RefreshCw}
            loading={healthQuery.isFetching}
            onClick={() => healthQuery.refetch()}
          >
            Chẩn đoán ngay
          </Button>
        </div>
      </Card>

      {data?.issues?.length > 0 && (
        <Card className="p-3.5 border-amber-300 bg-amber-50/75 dark:bg-amber-500/12 dark:border-amber-400/30 space-y-1.5">
          <p className="text-xs font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Phát hiện {data.issues.length} lưu ý vận hành cần kiểm tra:</span>
          </p>
          <ul className="list-disc pl-5 text-xs text-amber-900 dark:text-amber-100 space-y-0.5">
            {data.issues.map((iss, idx) => (
              <li key={idx}>{iss}</li>
            ))}
          </ul>
        </Card>
      )}

      {/* 3 Thẻ Đo tài nguyên Phần cứng, Tiến trình Node.js & MongoDB Engine */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4" />
              <span>CPU &amp; Bộ nhớ RAM Máy chủ</span>
            </span>
            <span className="font-mono text-xs font-extrabold text-heading">
              {resInfo.osMemPercent ?? 0}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                (resInfo.osMemPercent || 0) > 90 ? 'bg-rose-500' : 'bg-primary'
              }`}
              style={{ width: `${Math.min(100, resInfo.osMemPercent || 0)}%` }}
            />
          </div>
          <p className="text-xs text-foreground font-semibold truncate">
            {resInfo.cpuCores} nhân · {resInfo.cpuModel}
          </p>
          <p className="text-[11px] text-muted-foreground">
            RAM đang dùng: <strong>{formatFileSize(resInfo.osUsedMemBytes || 0)}</strong> /{' '}
            {formatFileSize(resInfo.osTotalMemBytes || 0)} (Trống:{' '}
            {formatFileSize(resInfo.osFreeMemBytes || 0)})
          </p>
        </Card>

        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5">
              <Server className="w-4 h-4" />
              <span>Tiến trình Máy chủ Ứng dụng</span>
            </span>
            <span className="font-mono text-xs font-extrabold text-heading">
              {resInfo.heapPercent ?? 0}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-teal-600 transition-all"
              style={{ width: `${Math.min(100, resInfo.heapPercent || 0)}%` }}
            />
          </div>
          <p className="text-xs text-foreground font-semibold">
            RSS: {formatFileSize(resInfo.processRssBytes || 0)} · PID #{envInfo.pid}
          </p>
          <p className="text-[11px] text-muted-foreground">
            V8 Heap: <strong>{formatFileSize(resInfo.heapUsedBytes || 0)}</strong> /{' '}
            {formatFileSize(resInfo.heapTotalBytes || 0)} · Cổng HTTP: {envInfo.port}
          </p>
        </Card>

        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 inline-flex items-center gap-1.5">
              <Database className="w-4 h-4" />
              <span>Cơ sở dữ liệu Trung tâm ({dbInfo.name})</span>
            </span>
            <Badge variant={dbInfo.connected ? 'success' : 'danger'}>
              {dbInfo.connected ? 'Đã kết nối' : 'Mất kết nối'}
            </Badge>
          </div>
          <p className="text-base font-extrabold text-heading tabular-nums">
            {(dbInfo.objectsCount || 0).toLocaleString('vi-VN')} tài liệu{' '}
            <span className="text-xs font-normal text-muted-foreground">
              ({dbInfo.collectionsCount || 0} bảng)
            </span>
          </p>
          <p className="text-[11px] text-muted-foreground">
            Dữ liệu: <strong>{formatFileSize(dbInfo.dataSizeBytes || 0)}</strong> · Chỉ mục ESR:{' '}
            <strong>{formatFileSize(dbInfo.indexSizeBytes || 0)}</strong> · Lưu trữ:{' '}
            {formatFileSize(dbInfo.storageSizeBytes || 0)}
          </p>
        </Card>
      </div>

      {/* Bảng Chẩn đoán Trạng thái 5 Dịch vụ Nền Cốt lõi */}
      <Card className="p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-2.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-heading">
              Trạng thái Chẩn đoán các Phân lớp &amp; Dịch vụ Vận hành
            </h3>
          </div>
          <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Uptime Hệ điều hành: {formatUptime(envInfo.osUptimeSeconds)}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {services.map((svc) => {
            const isHealthy = svc.status === 'healthy';
            const isWarn = svc.status === 'warning';
            return (
              <div
                key={svc.key}
                className="p-3.5 rounded-xl border border-border bg-surface-subtle/75 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      isHealthy
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : isWarn
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {svc.key === 'uploads' ? (
                      <HardDrive className="w-4.5 h-4.5" />
                    ) : svc.key === 'security' ? (
                      <ShieldCheck className="w-4.5 h-4.5" />
                    ) : (
                      <CheckCircle2 className="w-4.5 h-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-heading">{svc.name}</p>
                    <p className="text-[11.5px] text-muted-foreground mt-0.5 leading-relaxed">
                      {svc.detail}
                    </p>
                  </div>
                </div>

                <Badge
                  variant={isHealthy ? 'success' : isWarn ? 'warning' : 'danger'}
                  className="shrink-0"
                >
                  {isHealthy ? 'Tốt' : isWarn ? 'Lưu ý' : 'Sự cố'}
                </Badge>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
