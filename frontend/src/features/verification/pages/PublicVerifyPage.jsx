import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Award,
  Building2,
  CalendarRange,
  CheckCircle2,
  Copy,
  FileCheck2,
  Lock,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { VhbBrandLogo } from '../../../assets/VhbBrandLogo.jsx';
import { Badge, Button, Card, Input, Spinner } from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { ServerStatusBanner } from '../../../layouts/components/ServerStatusBanner.jsx';
import { formatDateTimeVN } from '../../../lib/formatters.js';
import httpClient from '../../../lib/httpClient.js';
import { buildQrSvgMarkup } from '../../../lib/qrSvg.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';

export default function PublicVerifyPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [inputCode, setInputCode] = useState(() => (routeCode ? decodeURIComponent(routeCode) : ''));
  const debouncedInput = useDebounce(inputCode, 500);
  const activeLookupCode = String(debouncedInput || '').trim();

  useEffect(() => {
    const nextDecoded = routeCode ? decodeURIComponent(routeCode) : '';
    setInputCode(nextDecoded);
  }, [routeCode]);

  const publicCfgQuery = useQuery({
    queryKey: ['public-config'],
    queryFn: () => httpClient.get('/public-config'),
    staleTime: 60_000,
  });
  const pubCfg = publicCfgQuery.data?.data || {};

  const verifyQuery = useQuery({
    queryKey: ['public-verify', activeLookupCode],
    queryFn: () =>
      httpClient.get(`/public-verify/${encodeURIComponent(activeLookupCode)}`),
    enabled: activeLookupCode.length >= 3,
    retry: false,
  });

  const record = verifyQuery.data?.data || null;
  const shareUrl =
    typeof window !== 'undefined' && record?.code
      ? `${window.location.origin}/xac-thuc/${encodeURIComponent(record.code)}`
      : '';
  const qrSvg = record?.code ? buildQrSvgMarkup(shareUrl || record.code, 108) : '';

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (clean.length < 3) {
      toast.warning('Vui lòng nhập Mã hồ sơ, Số quyết định, Số hợp đồng hoặc Số văn bằng cần tra cứu.');
      return;
    }
    navigate(`/xac-thuc/${encodeURIComponent(clean)}`, { replace: true });
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép đường dẫn xác thực điện tử chính thức.');
    } catch {
      toast.info(shareUrl);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      <ServerStatusBanner compact />

      {/* Header Cổng xác thực công khai */}
      <header className="vhb-brand-gradient text-white border-b border-white/12 px-4 sm:px-6 lg:px-10 py-3.5 print:hidden">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <VhbBrandLogo theme="dark" />
          <div className="flex items-center gap-2">
            <Link to={user ? '/' : '/dang-nhap'}>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={ArrowLeft}
                className="bg-white/12 text-white border border-white/20 hover:bg-white/20 hover:text-white"
              >
                {user ? 'Về Bảng điều hành' : 'Đăng nhập hệ thống'}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-5">
        {/* Khung tiêu đề & Ô nhập mã tra cứu (giữ 500ms debounce) */}
        <Card className="p-5 sm:p-6 space-y-4 border-primary/25 shadow-sm print:hidden">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-accent-soft text-primary flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-heading">
                  Cổng Tra cứu &amp; Xác thực Hồ sơ KH&amp;CN Điện tử (Mã QR)
                </h1>
                <Badge variant="indigo">Đối chiếu công khai 24/7</Badge>
              </div>
              <p className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
                Hệ thống đối chiếu chính thức của{' '}
                <strong className="text-foreground">
                  {pubCfg.schoolName || 'Trường Đại học Victoria Hòa Bình'}
                </strong>{' '}
                dành cho Đoàn kiểm định, Đơn vị đối tác và Nhà tuyển dụng khi quét Mã QR trên Giấy chứng nhận, Quyết định nghiệm thu, Hợp đồng NCKH hoặc Văn bằng SHTT.
              </p>
            </div>
          </div>

          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1">
              <Input
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder="Nhập Mã hồ sơ (VD: DT-CNTT-2026-001, SV-CNTT-2026-001), Số QĐ, Số HĐ, DOI, ISBN..."
                aria-label="Mã tra cứu xác thực hồ sơ KHCN"
              />
            </div>
            <Button type="submit" leftIcon={Search} className="shrink-0">
              Xác thực hồ sơ
            </Button>
          </form>

          {pubCfg.showDemoAccountsOnLogin && !activeLookupCode && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
              <span>Mã tra cứu mẫu:</span>
              {['DT-CNTT-2026-001', 'SV-CNTT-2026-001', 'GT-CNTT-2026-001', 'SH-CNTT-2026-001'].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setInputCode(sample);
                      navigate(`/xac-thuc/${sample}`, { replace: true });
                    }}
                    className="px-2 py-0.5 rounded-lg bg-surface-subtle border border-border font-mono text-[11.5px] font-semibold text-primary hover:bg-accent-soft transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                )
              )}
            </div>
          )}
        </Card>

        {/* Trạng thái đang kiểm tra */}
        {verifyQuery.isLoading && activeLookupCode.length >= 3 && (
          <Card className="p-10 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <Spinner size="lg" />
            <span>
              Đang đối chiếu mã <strong className="font-mono text-heading">{activeLookupCode}</strong> trên Cơ sở dữ liệu KH&amp;CN chính thức...
            </span>
          </Card>
        )}

        {/* Trạng thái KHÔNG TÌM THẤY (Cảnh báo giả mạo / sai mã) */}
        {verifyQuery.isError && activeLookupCode.length >= 3 && (
          <Card className="p-6 border-rose-300 dark:border-rose-500/40 bg-rose-50/60 dark:bg-rose-500/10 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-rose-800 dark:text-rose-200">
                  Không xác thực được hồ sơ mang mã “{activeLookupCode}”
                </h2>
                <p className="text-xs text-rose-700/90 dark:text-rose-300/90 leading-relaxed">
                  {verifyQuery.error?.message ||
                    'Mã định danh này không tồn tại hoặc đã bị thu hồi trên Cơ sở dữ liệu Quản lý KH&CN – Trường Đại học Victoria Hòa Bình. Vui lòng kiểm tra lại ký tự mã số trên văn bản gốc.'}
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* PHIẾU CHỨNG THỰC ĐIỆN TỬ CHÍNH THỨC KHI KHỚP HỒ SƠ */}
        {record && !verifyQuery.isLoading && (
          <Card className="overflow-hidden border-2 border-emerald-500/35 shadow-md">
            {/* Dải dấu xác thực */}
            <div
              className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${
                record.isOfficiallyVerified
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white'
                  : 'bg-gradient-to-r from-[#1C2766] to-[#3447A5] text-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                  {record.isOfficiallyVerified ? (
                    <ShieldCheck className="w-5 h-5 text-white" />
                  ) : (
                    <FileCheck2 className="w-5 h-5 text-white" />
                  )}
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                    {record.isOfficiallyVerified
                      ? 'Xác thực Điện tử Hợp lệ · Hồ sơ Chính thức'
                      : 'Hồ sơ Đã Ghi nhận trên Hệ thống Quản lý KH&CN'}
                  </p>
                  <p className="text-sm sm:text-base font-extrabold">
                    {record.issuer?.schoolName || 'Trường Đại học Victoria Hòa Bình'}
                  </p>
                </div>
              </div>

              <div className="text-right text-xs">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/18 font-mono font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{record.code}</span>
                </span>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Tiêu đề công trình + QR đối kiểm */}
              <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pb-4 border-b border-border">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="indigo">{record.recordTypeLabel}</Badge>
                    <Badge variant={record.isOfficiallyVerified ? 'success' : 'warning'}>
                      {record.statusLabel}
                    </Badge>
                    {record.gradeLabel && (
                      <Badge variant="success">Xếp loại: {record.gradeLabel}</Badge>
                    )}
                  </div>
                  <h2 className="text-base sm:text-lg font-extrabold text-heading leading-snug">
                    {record.title}
                  </h2>
                  {record.titleEn && (
                    <p className="text-xs italic text-muted-foreground">{record.titleEn}</p>
                  )}
                </div>

                {qrSvg && (
                  <div className="shrink-0 flex flex-col items-center p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs self-center sm:self-start">
                    <div
                      aria-label="Mã QR xác thực công khai"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                    <span className="mt-1 font-mono text-[10px] font-bold text-slate-700">
                      {record.code}
                    </span>
                  </div>
                )}
              </div>

              {/* Lưới thông tin đối chiếu chuẩn hóa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-[13px]">
                <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-primary" />
                    <span>{record.leaderLabel || 'Chủ nhiệm / Tác giả chính'}</span>
                  </p>
                  <p className="font-bold text-heading text-sm">{record.leaderName}</p>
                  {record.coContributors?.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Thành viên / Đồng tác giả: <strong className="text-foreground">{record.coContributors.join(', ')}</strong>
                    </p>
                  )}
                  {record.supervisors?.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      Giảng viên hướng dẫn: <strong className="text-foreground">{record.supervisors.join(', ')}</strong>
                    </p>
                  )}
                  {record.identifierExtra && (
                    <p className="text-xs font-mono text-primary pt-0.5">{record.identifierExtra}</p>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-primary" />
                    <span>Đơn vị Quản lý &amp; Phân cấp</span>
                  </p>
                  <p className="font-bold text-heading text-sm">{record.unitName}</p>
                  <p className="text-xs text-muted-foreground">
                    Cấp / Nơi công bố: <strong className="text-foreground">{record.levelOrVenue}</strong>
                  </p>
                  {record.field && (
                    <p className="text-xs text-muted-foreground">
                      Lĩnh vực: <strong className="text-foreground">{record.field}</strong>
                    </p>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <CalendarRange className="w-3.5 h-3.5 text-primary" />
                    <span>Năm học / Quyết định &amp; Hợp đồng</span>
                  </p>
                  <p className="font-semibold text-heading">
                    Năm thực hiện / công bố: <strong>{record.academicYear}</strong>
                  </p>
                  {record.decisionNumber && (
                    <p className="text-xs text-muted-foreground">
                      Số Quyết định / Văn bằng: <strong className="font-mono text-heading">{record.decisionNumber}</strong>
                    </p>
                  )}
                  {record.contractNumber && (
                    <p className="text-xs text-muted-foreground">
                      Số Hợp đồng KH&amp;CN: <strong className="font-mono text-heading">{record.contractNumber}</strong>
                    </p>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-primary" />
                    <span>Kết quả Thẩm định &amp; Ghi nhận</span>
                  </p>
                  <p className="font-semibold text-heading">
                    Trạng thái hồ sơ: <strong>{record.statusLabel}</strong>
                  </p>
                  {(record.gradeLabel || record.averageScore !== null) && (
                    <p className="text-xs text-muted-foreground">
                      Đánh giá Hội đồng:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-300">
                        {record.gradeLabel || 'Đạt'}
                        {record.averageScore !== null ? ` (${record.averageScore}/100 điểm)` : ''}
                      </strong>
                    </p>
                  )}
                  {record.awardsText && (
                    <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                      Thành tích / Giải thưởng: {record.awardsText}
                    </p>
                  )}
                </div>
              </div>

              {/* Chân phiếu xác thực & Tuân thủ NĐ 13/2023/NĐ-CP */}
              <div className="p-3.5 rounded-xl bg-accent-soft/55 border border-primary/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0 flex-1">
                  <p className="font-semibold text-heading flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span>
                      Cơ quan xác thực: {record.issuer?.departmentName} – {record.issuer?.schoolName}
                    </span>
                  </p>
                  <p className="text-[11.5px] text-muted-foreground">
                    Thời điểm đối chiếu: <strong>{formatDateTimeVN(record.issuer?.verifiedAt)}</strong> · Các trường dữ liệu cá nhân và tài chính nội bộ được ẩn tự động theo Nghị định 13/2023/NĐ-CP.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 print:hidden">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    leftIcon={Copy}
                    onClick={handleCopyLink}
                  >
                    Sao chép link
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    leftIcon={Printer}
                    onClick={() => window.print()}
                  >
                    In phiếu xác thực
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
