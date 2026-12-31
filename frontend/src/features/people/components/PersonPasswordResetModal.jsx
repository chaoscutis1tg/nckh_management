import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Modal,
  PasswordInput,
  Spinner,
} from '../../../components/index.js';
import { toast } from '../../../stores/toast.store.js';
import { peopleApi } from '../api/people.api.js';

const TYPE_LABELS = {
  student: 'Sinh viên',
  lecturer: 'Giảng viên',
  expert: 'Chuyên gia',
};

function generateRandomSafePassword() {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c = chars[Math.floor(Math.random() * chars.length)];
  return `Vhb@${digits}${c}`;
}

/**
 * Hộp thoại dành cho Quản trị viên (Admin) & Chuyên viên Phòng QLKH&XB (Staff)
 * hỗ trợ đặt lại mật khẩu (hoặc kích hoạt tài khoản & cấp mật khẩu) cho Sinh viên, Giảng viên và Nhân sự
 * khi họ quên mật khẩu và không thể tự khôi phục qua Email OTP.
 */
export function PersonPasswordResetModal({ open, person, onClose }) {
  const queryClient = useQueryClient();
  const [newPassword, setNewPassword] = useState('123456');
  const [saving, setSaving] = useState(false);
  const [issuedInfo, setIssuedInfo] = useState(null);

  const personId = person?._id || null;

  const statusQuery = useQuery({
    queryKey: ['people', 'account-status', personId],
    queryFn: () => peopleApi.getAccountStatus(personId),
    enabled: Boolean(open && personId),
    staleTime: 0,
  });

  useEffect(() => {
    if (open && person) {
      setNewPassword('123456');
      setIssuedInfo(null);
    }
  }, [open, person]);

  if (!person) return null;

  const statusData = statusQuery.data?.data || null;
  const linkedAccount = statusData?.account || null;
  const canManage = statusData ? Boolean(statusData.canManagePassword) : true;
  const personLabel = TYPE_LABELS[person.personType] || 'Nhân sự';

  const handleSavePassword = async (e) => {
    e?.preventDefault();
    const cleanPw = String(newPassword || '').trim();
    if (cleanPw.length < 6) {
      toast.warning('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }

    setSaving(true);
    try {
      const res = await peopleApi.resetAccountPassword(person._id, cleanPw);
      const data = res?.data || {};
      setIssuedInfo({
        ...data,
        plainPassword: cleanPw,
      });
      toast.success(
        res?.message || `Đã đặt lại mật khẩu cho ${personLabel} ${person.fullName}.`
      );
      queryClient.invalidateQueries({ queryKey: ['people', 'account-status', personId] });
      queryClient.invalidateQueries({ queryKey: ['system', 'users'] });
    } catch (err) {
      toast.error(err.message || 'Không thể đặt lại mật khẩu.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCredentials = async () => {
    if (!issuedInfo) return;
    const loginIds = [
      issuedInfo.personCode || person.code,
      issuedInfo.email || person.email,
      issuedInfo.username,
    ]
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx)
      .join(' hoặc ');

    const text = [
      `[Hệ thống Quản lý NCKH – ĐH Victoria Hòa Bình]`,
      `Họ và tên: ${person.fullName} (${personLabel})`,
      `Tài khoản đăng nhập: ${loginIds}`,
      `Mật khẩu mới: ${issuedInfo.plainPassword}`,
      `(Vui lòng đổi mật khẩu cá nhân sau khi đăng nhập)`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      toast.success('Đã sao chép thông tin đăng nhập để gửi cho Sinh viên / Nhân sự.');
    } catch {
      toast.info(`Mật khẩu mới: ${issuedInfo.plainPassword}`);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={`Đặt lại / Cấp mật khẩu đăng nhập – ${person.fullName}`}
      description="Hỗ trợ trực tiếp Sinh viên, Giảng viên & Nhân sự khi quên mật khẩu và không thể tự khôi phục qua Email."
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            {issuedInfo ? 'Hoàn tất & Đóng' : 'Hủy'}
          </Button>
          {!issuedInfo && (
            <Button
              size="sm"
              leftIcon={KeyRound}
              loading={saving}
              disabled={!canManage || statusQuery.isLoading}
              onClick={handleSavePassword}
            >
              {linkedAccount ? 'Đặt lại mật khẩu & Mở khóa' : 'Kích hoạt TK & Cấp mật khẩu'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {/* Thông tin nhân sự được hỗ trợ */}
        <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-heading text-sm">{person.fullName}</span>
            <Badge variant={person.personType === 'student' ? 'success' : 'indigo'}>
              {personLabel}
            </Badge>
          </div>
          <p className="text-muted-foreground">
            Mã số định danh: <strong className="font-mono text-primary">{person.code}</strong>
            {person.unitId?.name ? ` · ${person.unitId.name}` : ''}
            {person.studentClass ? ` · Lớp ${person.studentClass}` : ''}
          </p>
          {person.email && (
            <p className="text-muted-foreground">
              Email hồ sơ: <strong className="text-foreground">{person.email}</strong>
            </p>
          )}
        </div>

        {/* Trạng thái tài khoản liên kết hiện tại */}
        {statusQuery.isLoading ? (
          <div className="p-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Spinner size="sm" />
            <span>Đang kiểm tra tài khoản đăng nhập liên kết...</span>
          </div>
        ) : !canManage ? (
          <div className="p-3.5 rounded-xl border border-rose-300 bg-rose-50/70 dark:border-rose-500/40 dark:bg-rose-500/12 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Hồ sơ này đang gắn với tài khoản <strong>Quản trị viên hệ thống</strong>. Chỉ Quản trị viên mới được phép thay đổi mật khẩu tài khoản này.
            </span>
          </div>
        ) : linkedAccount ? (
          <div className="p-3 rounded-xl border border-primary/25 bg-accent-soft/55 flex items-start gap-2.5 text-xs">
            <UserCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-heading">
                Đã có tài khoản đăng nhập: <code className="font-mono text-primary">@{linkedAccount.username}</code>
              </p>
              <p className="text-muted-foreground">
                {linkedAccount.isLocked
                  ? 'Tài khoản đang bị khóa tạm do nhập sai nhiều lần — sẽ tự động mở khóa ngay khi lưu mật khẩu mới.'
                  : !linkedAccount.isActive
                    ? 'Tài khoản đang tạm ngừng — sẽ tự động mở hoạt động trở lại khi đặt mật khẩu mới.'
                    : 'Người dùng có thể đăng nhập bằng Mã số, Email hoặc Tên đăng nhập và mật khẩu mới bên dưới.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-400/35 bg-amber-50/75 dark:bg-amber-500/12 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-heading">
                Nhân sự này chưa được kích hoạt tài khoản đăng nhập
              </p>
              <p className="text-muted-foreground">
                Khi bấm lưu, hệ thống sẽ tự động tạo tài khoản gắn với mã{' '}
                <strong className="font-mono text-foreground">{person.code}</strong> để người dùng đăng nhập ngay.
              </p>
            </div>
          </div>
        )}

        {/* Kết quả sau khi đã đặt lại thành công */}
        {issuedInfo ? (
          <div className="p-4 rounded-xl border-2 border-emerald-500/40 bg-emerald-50/75 dark:bg-emerald-500/12 space-y-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-bold text-sm">
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
              <span>
                {issuedInfo.createdNewAccount
                  ? 'Đã kích hoạt tài khoản & cấp mật khẩu thành công!'
                  : 'Đã đặt lại mật khẩu & thu hồi phiên cũ thành công!'}
              </span>
            </div>

            <div className="p-3 rounded-lg bg-card border border-border space-y-1 font-mono text-xs">
              <p>
                <span className="font-sans text-muted-foreground">Đăng nhập bằng Mã số:</span>{' '}
                <strong className="text-primary">{issuedInfo.personCode || person.code}</strong>
              </p>
              <p>
                <span className="font-sans text-muted-foreground">Tên tài khoản:</span>{' '}
                <strong className="text-heading">{issuedInfo.username}</strong>
              </p>
              {(issuedInfo.email || person.email) && (
                <p>
                  <span className="font-sans text-muted-foreground">Hoặc Email:</span>{' '}
                  <strong className="text-heading">{issuedInfo.email || person.email}</strong>
                </p>
              )}
              <p>
                <span className="font-sans text-muted-foreground">Mật khẩu mới vừa cấp:</span>{' '}
                <strong className="text-emerald-700 dark:text-emerald-300 text-sm">
                  {issuedInfo.plainPassword}
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                size="sm"
                leftIcon={Copy}
                onClick={handleCopyCredentials}
              >
                Sao chép thông tin gửi cho {personLabel}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={RefreshCw}
                onClick={() => setIssuedInfo(null)}
              >
                Đổi mật khẩu khác
              </Button>
            </div>
          </div>
        ) : (
          canManage && (
            <form onSubmit={handleSavePassword} className="space-y-3">
              <PasswordInput
                label="Mật khẩu mới cấp cho người dùng (tối thiểu 6 ký tự)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới..."
              />

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">Điền nhanh:</span>
                {[
                  { label: 'Mặc định 123456', val: '123456' },
                  { label: 'Chuẩn Vhb@12345', val: 'Vhb@12345' },
                  ...(person.code && person.code.length >= 6
                    ? [{ label: `Theo mã (${person.code})`, val: person.code }]
                    : []),
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setNewPassword(preset.val)}
                    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                      newPassword === preset.val
                        ? 'bg-primary text-white border-primary'
                        : 'bg-card text-heading border-border hover:border-primary/40'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setNewPassword(generateRandomSafePassword())}
                  className="px-2.5 py-1 rounded-lg border border-primary/30 bg-accent-soft text-primary text-[11px] font-bold hover:bg-primary/15 transition-colors cursor-pointer"
                >
                  Sinh ngẫu nhiên
                </button>
              </div>
            </form>
          )
        )}
      </div>
    </Modal>
  );
}
