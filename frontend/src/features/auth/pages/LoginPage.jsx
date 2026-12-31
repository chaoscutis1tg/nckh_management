import { useState } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  Scale,
  UserCheck,
} from 'lucide-react';
import AuthSplitLayout from '../../../layouts/AuthSplitLayout.jsx';
import { VhbBrandLogo } from '../../../assets/VhbBrandLogo.jsx';
import {
  Alert,
  Button,
  Input,
  LegalComplianceModal,
  Modal,
  PasswordInput,
} from '../../../components/index.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { useUiStore } from '../../../stores/ui.store.js';
import { toast } from '../../../stores/toast.store.js';
import { systemOverviewApi } from '../../dashboard/api/system.api.js';
import { authApi } from '../api/auth.api.js';
import { loginSchema } from '../schemas/login.schema.js';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated, authNotice, setSession, clearNotice } = useAuthStore();
  const themeMode = useUiStore((s) => s.themeMode);
  const [legalOpen, setLegalOpen] = useState(false);
  const [serverError, setServerError] = useState(null);

  // State cho luồng Quên mật khẩu & Đặt lại mật khẩu bằng OTP Email (2 bước)
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'verify'
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetInfo, setResetInfo] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const publicCfgQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: systemOverviewApi.getPublicConfig,
    staleTime: 30_000,
  });
  const publicCfg = publicCfgQuery.data?.data || null;
  const showDemoAccounts =
    publicCfg !== null
      ? Boolean(publicCfg.showDemoAccountsOnLogin)
      : !import.meta.env.PROD;

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values) => {
    setServerError(null);
    clearNotice();
    try {
      const res = await authApi.login(values);
      queryClient.clear();
      setSession(res.data);
      toast.success(`Xin chào, ${res.data.fullName}!`);
      const target = location.state?.from || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setServerError(err.message);
    }
  };

  const fillDemoAccount = (identifier, password) => {
    setServerError(null);
    setValue('username', identifier, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  const openForgotModal = () => {
    const typed = String(getValues('username') || '').trim();
    setForgotIdentifier(typed);
    setForgotStep('request');
    setResetInfo(null);
    setOtpCode('');
    setNewPassword('');
    setConfirmPassword('');
    setForgotError('');
    setForgotOpen(true);
  };

  const handleRequestOtp = async (e) => {
    e?.preventDefault();
    const idVal = forgotIdentifier.trim();
    if (!idVal) {
      setForgotError('Vui lòng nhập Email, tên đăng nhập, mã giảng viên hoặc mã sinh viên.');
      return;
    }
    setForgotError('');
    setForgotLoading(true);
    try {
      const res = await authApi.requestPasswordReset({ identifier: idVal });
      setResetInfo(res.data);
      setOtpCode('');
      setForgotStep('verify');
      toast.success(res.message);
    } catch (err) {
      setForgotError(err.message);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleConfirmResetPassword = async (e) => {
    e?.preventDefault();
    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setForgotError('Vui lòng nhập đúng mã xác thực OTP gồm 6 chữ số.');
      return;
    }
    if (newPassword.length < 6) {
      setForgotError('Mật khẩu mới phải có tối thiểu 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setForgotError('Mật khẩu xác nhận không trùng khớp.');
      return;
    }

    setForgotError('');
    setForgotLoading(true);
    try {
      const res = await authApi.resetPasswordWithOtp({
        identifier: forgotIdentifier.trim(),
        otp: cleanOtp,
        newPassword,
      });
      toast.success(res.message);
      setValue('username', forgotIdentifier.trim(), { shouldValidate: true });
      setValue('password', '', { shouldValidate: false });
      setForgotOpen(false);
    } catch (err) {
      setForgotError(err.message);
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-5">
        <VhbBrandLogo theme={themeMode === 'dark' ? 'dark' : 'light'} />

        <div className="pt-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
            VHB IRIS · KHÔNG GIAN LÀM VIỆC CỦA BẠN
          </p>
          <h1 className="text-[28px] font-bold text-heading mt-1 tracking-tight">
            Đăng nhập
          </h1>
          <p className="text-[13.5px] text-muted-foreground mt-1.5 leading-relaxed">
            Đăng nhập bằng <strong>Email</strong>, <strong>Tên đăng nhập</strong>,{' '}
            <strong>Mã giảng viên</strong> hoặc <strong>Mã sinh viên</strong> của bạn.
          </p>
        </div>

        {publicCfg?.maintenanceMode && (
          <Alert variant="warning">
            <strong>Thông báo bảo trì:</strong>{' '}
            {publicCfg.maintenanceMessage ||
              'Hệ thống đang tạm bảo trì nâng cấp. Hiện chỉ mở đăng nhập cho Quản trị viên hệ thống.'}
          </Alert>
        )}

        {serverError ? (
          <Alert variant="error">{serverError}</Alert>
        ) : authNotice ? (
          <Alert variant="notice" showIcon={false}>
            {authNotice}
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label="Email / Tên đăng nhập / Mã GV – Mã SV"
            leftIcon={UserCheck}
            placeholder="Nhập Email, tên đăng nhập, mã giảng viên hoặc mã SV"
            autoComplete="username"
            error={errors.username?.message}
            {...register('username')}
          />

          <PasswordInput
            label="Mật khẩu"
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="pt-1.5">
            <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
              Đăng nhập
            </Button>
          </div>
        </form>

        <div className="text-center">
          <button
            type="button"
            onClick={openForgotModal}
            className="text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary rounded px-1 cursor-pointer"
          >
            Quên mật khẩu?
          </button>
        </div>

        {/* Gợi ý nhanh tài khoản mẫu (Admin bật/tắt trực tiếp trong Cấu hình Hệ thống) */}
        {showDemoAccounts && (
          <div className="px-3 py-2.5 rounded-xl bg-surface-subtle border border-border text-[11.5px] text-muted-foreground space-y-1.5">
            <span className="font-medium block">Điền nhanh tài khoản trải nghiệm:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { u: 'admin', p: '123456', label: 'admin' },
                { u: 'subadmin', p: '123456', label: 'subadmin' },
                { u: 'chuyenvien', p: 'Vhb@12345', label: 'chuyenvien' },
                { u: 'truongkhoa', p: 'Vhb@12345', label: 'truongkhoa' },
                { u: 'GV-CNTT-2026-001', p: 'Vhb@12345', label: 'Mã GV' },
                { u: 'SV-CNTT-2026-001', p: 'Vhb@12345', label: 'Mã SV' },
              ].map((acc) => (
                <button
                  key={acc.u}
                  type="button"
                  onClick={() => fillDemoAccount(acc.u, acc.p)}
                  className="px-2 py-0.5 rounded bg-card border border-border font-mono text-primary hover:bg-primary hover:text-white transition-colors cursor-pointer"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
          <a
            href="/xac-thuc"
            className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Tra cứu &amp; Xác thực Mã QR</span>
          </a>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 shrink-0" />
            <span>Pháp lý &amp; Bảo mật NĐ 13/2023</span>
          </button>
        </div>
      </div>

      <LegalComplianceModal open={legalOpen} onClose={() => setLegalOpen(false)} />

      {/* Hộp thoại Quên mật khẩu & Đặt lại mật khẩu qua Email OTP (2 bước) */}
      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title={
          forgotStep === 'request'
            ? 'Khôi phục mật khẩu tài khoản'
            : 'Xác thực OTP & Đặt mật khẩu mới'
        }
        description={
          forgotStep === 'request'
            ? 'Nhập Email, Tên đăng nhập, Mã giảng viên hoặc Mã sinh viên để nhận mã xác thực 6 chữ số qua Email.'
            : `Mã xác thực đã được gửi tới hộp thư ${resetInfo?.maskedEmail || ''} (tài khoản: ${resetInfo?.username || ''}).`
        }
        size="md"
        footer={
          forgotStep === 'request' ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setForgotOpen(false)}>
                Hủy
              </Button>
              <Button
                size="sm"
                leftIcon={Mail}
                loading={forgotLoading}
                onClick={handleRequestOtp}
              >
                Gửi mã xác thực
              </Button>
            </>
          ) : (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={ArrowLeft}
                  disabled={forgotLoading}
                  onClick={() => {
                    setForgotStep('request');
                    setForgotError('');
                  }}
                >
                  Đổi tài khoản
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={RefreshCw}
                  loading={forgotLoading}
                  onClick={handleRequestOtp}
                >
                  Gửi lại mã
                </Button>
              </div>
              <Button
                size="sm"
                leftIcon={CheckCircle2}
                loading={forgotLoading}
                onClick={handleConfirmResetPassword}
              >
                Đặt lại mật khẩu
              </Button>
            </div>
          )
        }
      >
        {forgotStep === 'request' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            {forgotError && <Alert variant="error">{forgotError}</Alert>}

            <Input
              label="Email / Tên đăng nhập / Mã giảng viên / Mã sinh viên"
              required
              leftIcon={Mail}
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="VD: dovankhoa091@gmail.com hoặc mã GV / mã SV"
              autoFocus
            />

            <Alert variant="info">
              Hệ thống sẽ gửi mã xác thực <strong>OTP gồm 6 chữ số</strong> (hiệu lực trong 10 phút)
              tới địa chỉ Email gắn với tài khoản hoặc hồ sơ nhân sự/sinh viên của bạn.
            </Alert>
          </form>
        ) : (
          <form onSubmit={handleConfirmResetPassword} className="space-y-3.5">
            {forgotError && <Alert variant="error">{forgotError}</Alert>}

            {resetInfo?.devOtpPreview && (
              <Alert variant="info">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Hộp thư nội bộ (môi trường phát triển): Mã xác thực của bạn là{' '}
                    <strong className="font-mono text-primary text-sm tracking-widest">
                      {resetInfo.devOtpPreview}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setOtpCode(String(resetInfo.devOtpPreview))}
                    className="px-2 py-0.5 rounded bg-primary text-white text-xs font-semibold cursor-pointer"
                  >
                    Điền mã
                  </button>
                </div>
              </Alert>
            )}

            <Input
              label="Mã xác thực OTP (6 chữ số trong Email)"
              required
              leftIcon={KeyRound}
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Nhập 6 chữ số (VD: 482915)"
              className="font-mono tracking-[0.25em] font-bold"
              autoFocus
            />

            <PasswordInput
              label="Mật khẩu mới"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
              autoComplete="new-password"
            />

            <PasswordInput
              label="Xác nhận mật khẩu mới"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              autoComplete="new-password"
            />
          </form>
        )}
      </Modal>
    </AuthSplitLayout>
  );
}
