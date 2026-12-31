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
  Table2,
  Users,
} from 'lucide-react';
import { VhbBrandLogo } from '../../../assets/VhbBrandLogo.jsx';
import { Badge, Button, Card, Input, Spinner } from '../../../components/index.js';
import { OfficialMeritCertificateView } from '../../../components/shared/OfficialMeritCertificateView.jsx';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { ServerStatusBanner } from '../../../layouts/components/ServerStatusBanner.jsx';
import { buildOfficialCertificateMeta } from '../../../lib/certificateSerial.js';
import { formatDateTimeVN } from '../../../lib/formatters.js';
import httpClient from '../../../lib/httpClient.js';
import { openPrintableMeritCertificateWindow } from '../../../lib/meritCertificatePrint.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';

export default function PublicVerifyPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  const [inputCode, setInputCode] = useState(() => (routeCode ? decodeURIComponent(routeCode) : ''));
  const [viewMode, setViewMode] = useState('both'); // 'certificate' | 'both' | 'details'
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
  const certMeta = record
    ? record.certificateMeta ||
      buildOfficialCertificateMeta({
        code: record.code,
        academicYear: record.academicYear,
        gradeLabel: record.gradeLabel,
        awardsText: record.awardsText,
        categoryKey: record.categoryKey,
      })
    : null;

  const shareUrl =
    typeof window !== 'undefined' && certMeta?.certificateSerial
      ? `${window.location.origin}/xac-thuc/${encodeURIComponent(certMeta.certificateSerial)}`
      : '';

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const clean = inputCode.trim();
    if (clean.length < 3) {
      toast.warning(
        'Vui lòng nhập Số hiệu Giấy khen (GK-VHB/...), Mã hồ sơ, Số quyết định hoặc Số văn bằng cần tra cứu.'
      );
      return;
    }
    navigate(`/xac-thuc/${encodeURIComponent(clean)}`, { replace: true });
  };

  const handleCopySerial = async () => {
    if (!certMeta?.certificateSerial) return;
    try {
      await navigator.clipboard.writeText(certMeta.certificateSerial);
      toast.success(`Đã sao chép Số hiệu ${certMeta.honorHeading}: ${certMeta.certificateSerial}`);
    } catch {
      toast.info(certMeta.certificateSerial);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Đã sao chép đường dẫn xác thực Giấy khen điện tử chính thức.');
    } catch {
      toast.info(shareUrl);
    }
  };

  const handlePrintCertificate = () => {
    if (!record || !certMeta) return;
    const ok = openPrintableMeritCertificateWindow({
      code: record.code,
      title: record.title,
      titleEn: record.titleEn,
      unitName: record.unitName,
      schoolName: record.issuer?.schoolName || pubCfg.schoolName || 'Trường Đại học Victoria Hòa Bình',
      academicYear: record.academicYear,
      leaderLabel: record.leaderLabel,
      leaderName: record.leaderName,
      identifierExtra: record.identifierExtra,
      coContributors: record.coContributors,
      supervisors: record.supervisors,
      decisionNumber: record.decisionNumber,
      gradeLabel: record.gradeLabel,
      averageScore: record.averageScore,
      awardsText: record.awardsText,
      categoryKey: record.categoryKey,
      certificateMeta: certMeta,
    });
    if (!ok) {
      toast.warning('Trình duyệt đang chặn cửa sổ bật lên (Pop-up). Vui lòng cho phép để in Giấy khen A4.');
    }
  };

  const sampleSerial = buildOfficialCertificateMeta({
    code: 'DT-CNTT-2026-001',
    academicYear: '2026-2027',
    gradeCode: 'xuat_sac',
    gradeLabel: 'Xuất sắc',
  }).certificateSerial;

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

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
        {/* Khung tiêu đề & Ô nhập Số hiệu Giấy khen / Mã tra cứu (giữ 500ms debounce) */}
        <Card className="p-5 sm:p-6 space-y-4 border-primary/25 shadow-sm print:hidden">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-accent-soft text-primary flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold text-heading">
                  Cổng Xác thực Văn bằng &amp; Hồ sơ KH&amp;CN VHB IRIS (Mã QR)
                </h1>
                <Badge variant="indigo">
                  {pubCfg.publicDomain || 'vhbiris.io.vn'} · Sổ gốc 24/7
                </Badge>
              </div>
              <p className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed">
                Nhập <strong className="text-foreground">Số hiệu Giấy khen / Giấy chứng nhận</strong> (VD:{' '}
                <code className="font-mono text-primary">{sampleSerial}</code>), Mã đề tài, Số Quyết định nghiệm thu, Số Hợp đồng hoặc quét Mã QR trên văn bằng để xem bản gốc điện tử của{' '}
                <strong className="text-foreground">
                  {pubCfg.schoolName || 'Trường Đại học Victoria Hòa Bình'}
                </strong>
                .
              </p>
            </div>
          </div>

          <form onSubmit={handleManualSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex-1">
              <Input
                id="public-verify-code"
                name="verifyCode"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value)}
                placeholder={`Nhập Số hiệu Giấy khen (${sampleSerial}), Mã hồ sơ (DT-CNTT-2026-001), Số QĐ, DOI, ISBN...`}
                aria-label="Số hiệu Giấy khen hoặc Mã tra cứu xác thực hồ sơ KHCN"
              />
            </div>
            <Button type="submit" leftIcon={Search} className="shrink-0">
              Xác thực văn bằng
            </Button>
          </form>

          {pubCfg.showDemoAccountsOnLogin && !activeLookupCode && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
              <span>Tra cứu mẫu nhanh:</span>
              {[sampleSerial, 'DT-CNTT-2026-001', 'SV-CNTT-2024-061', 'SH-CNTT-2026-001'].map(
                (sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setInputCode(sample);
                      navigate(`/xac-thuc/${encodeURIComponent(sample)}`, { replace: true });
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
              Đang đối chiếu mã <strong className="font-mono text-heading">{activeLookupCode}</strong> trên Sổ đăng ký Khen thưởng &amp; KH&amp;CN...
            </span>
          </Card>
        )}

        {/* Trạng thái KHÔNG TÌM THẤY / SAI CHECKSUM SỐ HIỆU */}
        {verifyQuery.isError && activeLookupCode.length >= 3 && (
          <Card className="p-6 border-rose-300 dark:border-rose-500/40 bg-rose-50/60 dark:bg-rose-500/10 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-sm sm:text-base font-bold text-rose-800 dark:text-rose-200">
                  Không xác thực được Số hiệu / Mã hồ sơ “{activeLookupCode}”
                </h2>
                <p className="text-xs text-rose-700/90 dark:text-rose-300/90 leading-relaxed">
                  {verifyQuery.error?.message ||
                    'Số hiệu Giấy khen hoặc mã hồ sơ này không tồn tại, bị sai ký tự kiểm chứng chống giả mạo hoặc đã bị thu hồi trên Sổ gốc Quản lý KH&CN – Trường Đại học Victoria Hòa Bình.'}
                </p>
              </div>
            </div>
          </Card>
        )}

        {/* KẾT QUẢ XÁC THỰC HỢP LỆ: HIỂN THỊ TỜ GIẤY KHEN CHÍNH THỨC + BẢNG ĐỐI CHIẾU SỔ GỐC */}
        {record && certMeta && !verifyQuery.isLoading && (
          <div className="space-y-4">
            {/* Thanh chứng nhận hợp lệ + Công cụ In Giấy khen A4 & Chuyển chế độ xem */}
            <Card className="p-3.5 sm:px-5 border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/12 flex flex-wrap items-center justify-between gap-3 print:hidden">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  {record.isOfficiallyVerified ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <FileCheck2 className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold text-emerald-900 dark:text-emerald-200 uppercase tracking-wide">
                      {record.isOfficiallyVerified
                        ? `Văn bằng ${certMeta.honorHeading} Hợp lệ · Khớp Sổ gốc VHB`
                        : 'Hồ sơ Đang Thực hiện / Thẩm định trên Hệ thống VHB'}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySerial}
                      title="Bấm để sao chép Số hiệu Giấy khen"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-500/40 font-mono text-[11px] font-extrabold text-[#991B1B] dark:text-amber-300 cursor-pointer hover:bg-amber-50"
                    >
                      <span>{certMeta.certificateSerial}</span>
                      <Copy className="w-3 h-3 opacity-75" />
                    </button>
                  </div>
                  <p className="text-emerald-800/85 dark:text-emerald-200/80 truncate mt-0.5">
                    Vào sổ cấp số: <strong className="font-mono">{certMeta.registryBookNo}</strong> · Mã hồ sơ:{' '}
                    <strong className="font-mono">{record.code}</strong>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-0.5 rounded-xl bg-card border border-border text-xs">
                  {[
                    { key: 'both', label: 'Giấy khen & Sổ gốc', icon: Award },
                    { key: 'certificate', label: 'Chỉ Giấy khen', icon: CheckCircle2 },
                    { key: 'details', label: 'Bảng tra cứu', icon: Table2 },
                  ].map((tab) => {
                    const TabIcon = tab.icon;
                    const active = viewMode === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setViewMode(tab.key)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary text-white'
                            : 'text-muted-foreground hover:text-heading'
                        }`}
                      >
                        <TabIcon className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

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
                  onClick={handlePrintCertificate}
                >
                  In {certMeta.honorHeading} A4
                </Button>
              </div>
            </Card>

            {/* TỜ GIẤY KHEN / GIẤY CHỨNG NHẬN ĐIỆN TỬ TRANG TRỌNG */}
            {(viewMode === 'both' || viewMode === 'certificate') && (
              <OfficialMeritCertificateView
                code={record.code}
                title={record.title}
                titleEn={record.titleEn}
                unitName={record.unitName}
                schoolName={record.issuer?.schoolName || 'Trường Đại học Victoria Hòa Bình'}
                academicYear={record.academicYear}
                leaderLabel={record.leaderLabel}
                leaderName={record.leaderName}
                identifierExtra={record.identifierExtra}
                coContributors={record.coContributors}
                supervisors={record.supervisors}
                decisionNumber={record.decisionNumber}
                gradeLabel={record.gradeLabel}
                averageScore={record.averageScore}
                awardsText={record.awardsText}
                categoryKey={record.categoryKey}
                certificateMeta={certMeta}
                isOfficiallyVerified={record.isOfficiallyVerified}
              />
            )}

            {/* BẢNG THÔNG TIN ĐỐI CHIẾU SỔ GỐC HỌC THUẬT & TUÂN THỦ NĐ 13/2023/NĐ-CP */}
            {(viewMode === 'both' || viewMode === 'details') && (
              <Card className="p-5 sm:p-6 space-y-4 border-border">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <Table2 className="w-4 h-4 text-primary" />
                    <h3 className="text-sm font-bold text-heading">
                      Thông tin Trích lục Sổ Đăng ký Khen thưởng &amp; Hồ sơ KH&amp;CN
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="indigo">{record.recordTypeLabel}</Badge>
                    <Badge variant={record.isOfficiallyVerified ? 'success' : 'warning'}>
                      {record.statusLabel}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs sm:text-[13px]">
                  <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-primary" />
                      <span>Định danh Văn bằng &amp; Sổ gốc</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Số hiệu {certMeta.honorHeading}:{' '}
                      <strong className="font-mono text-[#991B1B] dark:text-amber-300 font-bold">
                        {certMeta.certificateSerial}
                      </strong>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Số vào sổ cấp: <strong className="font-mono text-heading">{certMeta.registryBookNo}</strong>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Mã hồ sơ KH&amp;CN: <strong className="font-mono text-primary">{record.code}</strong>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-subtle border border-border space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-primary" />
                      <span>{record.leaderLabel || 'Chủ nhiệm / Tác giả chính'}</span>
                    </p>
                    <p className="font-bold text-heading text-sm">{record.leaderName}</p>
                    {record.coContributors?.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Thành viên / Đồng tác giả:{' '}
                        <strong className="text-foreground">{record.coContributors.join(', ')}</strong>
                      </p>
                    )}
                    {record.supervisors?.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        Giảng viên hướng dẫn:{' '}
                        <strong className="text-foreground">{record.supervisors.join(', ')}</strong>
                      </p>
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
                      <span>Quyết định, Hợp đồng &amp; Thẩm định</span>
                    </p>
                    <p className="font-semibold text-heading">
                      Năm thực hiện / công bố: <strong>{record.academicYear}</strong>
                    </p>
                    {record.decisionNumber && (
                      <p className="text-xs text-muted-foreground">
                        Số Quyết định / Văn bằng:{' '}
                        <strong className="font-mono text-heading">{record.decisionNumber}</strong>
                      </p>
                    )}
                    {record.contractNumber && (
                      <p className="text-xs text-muted-foreground">
                        Số Hợp đồng KH&amp;CN:{' '}
                        <strong className="font-mono text-heading">{record.contractNumber}</strong>
                      </p>
                    )}
                    {(record.gradeLabel || record.averageScore !== null) && (
                      <p className="text-xs text-muted-foreground">
                        Kết quả Hội đồng:{' '}
                        <strong className="text-emerald-700 dark:text-emerald-300">
                          {record.gradeLabel || 'Đạt'}
                          {record.averageScore !== null ? ` (${record.averageScore}/100 điểm)` : ''}
                        </strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-accent-soft/55 border border-primary/20 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5 text-heading font-semibold">
                    <Lock className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span>
                      Cơ quan quản lý sổ gốc: {record.issuer?.departmentName} – {record.issuer?.schoolName}
                    </span>
                  </span>
                  <span>
                    Thời điểm tra cứu: <strong>{formatDateTimeVN(record.issuer?.verifiedAt)}</strong> · Bảo vệ DLCN theo NĐ 13/2023/NĐ-CP
                  </span>
                </div>
              </Card>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
