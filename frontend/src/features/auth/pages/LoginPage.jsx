import { useState } from 'react';
import { useNavigate, useLocation, Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Scale } from 'lucide-react';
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
  const [forgotOpen, setForgotOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [serverError, setServerError] = useState(null);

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

  const fillDemoAccount = (username, password) => {
    setServerError(null);
    setValue('username', username, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-5">
        <VhbBrandLogo theme={themeMode === 'dark' ? 'dark' : 'light'} />

        <div className="pt-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
            KHÔNG GIAN LÀM VIỆC CỦA BẠN
          </p>
          <h1 className="text-[28px] font-bold text-heading mt-1 tracking-tight">
            Đăng nhập
          </h1>
          <p className="text-[13.5px] text-muted-foreground mt-1.5 leading-relaxed">
            Truy cập dữ liệu nghiên cứu được phân quyền theo tài khoản của nhà trường.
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
            label="Tên đăng nhập"
            placeholder="Nhập tên đăng nhập"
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
            onClick={() => setForgotOpen(true)}
            className="text-[13px] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary rounded px-1"
          >
            Quên mật khẩu?
          </button>
        </div>

        {/* Gợi ý nhanh 5 tài khoản mẫu (Admin bật/tắt trực tiếp trong Cấu hình Hệ thống DB) */}
        {showDemoAccounts && (
          <div className="px-3 py-2.5 rounded-xl bg-surface-subtle border border-border text-[11.5px] text-muted-foreground space-y-1.5">
            <span className="font-medium block">Tài khoản trải nghiệm 5 vai trò:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { u: 'admin', p: 'Admin@123', label: 'admin' },
                { u: 'chuyenvien', p: 'Vhb@12345', label: 'chuyenvien' },
                { u: 'truongkhoa', p: 'Vhb@12345', label: 'truongkhoa' },
                { u: 'giangvien', p: 'Vhb@12345', label: 'giangvien' },
                { u: 'sinhvien', p: 'Vhb@12345', label: 'sinhvien' },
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
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
            <span>Phiên đăng nhập bảo mật · Tuân thủ NĐ 13/2023/NĐ-CP</span>
          </span>
          <button
            type="button"
            onClick={() => setLegalOpen(true)}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
          >
            <Scale className="w-3.5 h-3.5 shrink-0" />
            <span>Pháp lý &amp; Bảo mật DLCN</span>
          </button>
        </div>
      </div>

      <LegalComplianceModal open={legalOpen} onClose={() => setLegalOpen(false)} />

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Hỗ trợ cấp lại mật khẩu"
        size="sm"
        footer={
          <Button size="sm" onClick={() => setForgotOpen(false)}>
            Đã hiểu
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground leading-relaxed">
          Theo quy định bảo mật của <strong>Phòng Quản lý Khoa học và Xuất bản (QLKH&amp;XB)</strong>, tài khoản chuyên viên được quản lý tập trung. Vui lòng liên hệ Quản trị viên hệ thống để được đặt lại mật khẩu và mở khóa tài khoản.
        </p>
      </Modal>
    </AuthSplitLayout>
  );
}
