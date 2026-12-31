import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  RefreshCw,
  FolderKanban,
  BookOpenText,
  Award,
  UserCheck,
  Layers,
  AlertCircle,
  History,
  BarChart3,
  PieChart as PieChartIcon,
  TrendingUp,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Sparkles,
  AlertTriangle,
  CalendarRange,
  Clock,
  GraduationCap,
  Mail,
  QrCode,
  Send,
  TrendingDown,
  Wallet,
  Calculator,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  OfficialReportModal,
  Pagination,
  Spinner,
} from '../../../components/index.js';
import {
  formatDateTimeVN,
  formatDateVN,
  sanitizeUserFacingText,
} from '../../../lib/formatters.js';
import { formatRemainingDurationVN } from '../../../lib/proposalDraftStorage.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { useUiStore } from '../../../stores/ui.store.js';
import { systemOverviewApi } from '../api/system.api.js';
import { useSystemOverview } from '../hooks/useSystemOverview.js';

const DASHBOARD_ACADEMIC_YEARS = [
  { value: 'ALL', label: 'Tất cả 5 năm (2022–2027)' },
  { value: '2026-2027', label: 'Năm học 2026–2027' },
  { value: '2025-2026', label: 'Năm học 2025–2026' },
  { value: '2024-2025', label: 'Năm học 2024–2025' },
  { value: '2023-2024', label: 'Năm học 2023–2024' },
  { value: '2022-2023', label: 'Năm học 2022–2023' },
];

const FACULTY_SERIES_COLORS = ['#3447A5', '#0D9488', '#7C3AED', '#D97706', '#2563EB', '#E11D48'];

function UnitChartTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const unitFull = payload[0]?.payload?.unitName || label;
  return (
    <div className="rounded-xl border border-border bg-card/96 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs">
      <p className="font-bold text-heading mb-1.5">
        {unitFull} <span className="font-mono text-primary">({label})</span>
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-bold text-heading tabular-nums">{entry.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PortfolioTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="rounded-xl border border-border bg-card/96 backdrop-blur-md px-3 py-2 shadow-lg text-xs">
      <div className="flex items-center gap-2">
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: item.payload?.color || '#3447A5' }}
        />
        <span className="font-semibold text-heading">{item.name}:</span>
        <span className="font-bold text-primary tabular-nums">{item.value} hồ sơ</span>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const isDark = useUiStore((s) => s.themeMode === 'dark');
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canViewConversions = useAuthStore((s) => s.canViewConversions());
  const canExport = useAuthStore((s) => s.canExportReports());
  const role = user?.role || 'lecturer';
  const isStudent = role === 'student';
  const isLecturer = role === 'lecturer';
  const isFacultyLeader = role === 'faculty_leader';
  const isPersonalScope = isStudent || isLecturer;
  const isManagerScope = ['admin', 'staff', 'faculty_leader'].includes(role);

  const [selectedYear, setSelectedYear] = useState('ALL');
  const { health, modules, summary, analytics, isLoading, isFetching, error, refetchAll } =
    useSystemOverview(selectedYear);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [chartTab, setChartTab] = useState(() =>
    ['admin', 'staff'].includes(user?.role) ? 'unit' : 'trend'
  ); // 'unit' | 'trend' | 'fiveYear' | 'majors'
  const effectiveChartTab =
    !canFilterByUnit && (chartTab === 'unit' || chartTab === 'fiveYear')
      ? 'trend'
      : chartTab;
  const [feedTab, setFeedTab] = useState('activity'); // 'activity' | 'roadmap'
  const effectiveFeedTab = isPersonalScope ? 'activity' : feedTab;
  const [activityPage, setActivityPage] = useState(1);
  const [roadmapPage, setRoadmapPage] = useState(1);
  const [quotaPage, setQuotaPage] = useState(1);
  const [sendingDeadlineEmail, setSendingDeadlineEmail] = useState(false);
  const [sendingDisburseEmail, setSendingDisburseEmail] = useState(false);
  const feedPageSize = 5;
  const quotaPageSize = 6;

  const handleSendDeadlineReminders = async () => {
    setSendingDeadlineEmail(true);
    try {
      const res = await systemOverviewApi.sendDeadlineReminders();
      toast.success(
        res?.message || 'Đã gửi email nhắc hạn nghiệm thu cho Chủ nhiệm/Chủ biên.',
        'Nhắc tiến độ Nghiệm thu (SMTP)'
      );
      refetchAll();
    } catch (err) {
      toast.error(err.message || 'Không thể gửi email nhắc hạn nghiệm thu.');
    } finally {
      setSendingDeadlineEmail(false);
    }
  };

  const handleSendDisbursementReminders = async () => {
    setSendingDisburseEmail(true);
    try {
      const res = await systemOverviewApi.sendDisbursementReminders();
      toast.success(
        res?.message || 'Đã gửi email nhắc xác nhận giải ngân 2 phía.',
        'Nhắc xác nhận Giải ngân (SMTP)'
      );
      refetchAll();
    } catch (err) {
      toast.error(err.message || 'Không thể gửi email nhắc xác nhận giải ngân.');
    } finally {
      setSendingDisburseEmail(false);
    }
  };

  const counts = summary?.counts || {};
  const recentLogs = summary?.recentLogs || [];
  const deadlineAlerts = summary?.deadlineAlerts || [];
  const proposalWindow = summary?.proposalWindow || null;
  const completedModulesCount = modules.filter((m) => m.status === 'completed').length;

  const byUnitData = (analytics?.byUnit || []).map((u) => ({
    ...u,
    materialsAndIp: (u.teachingMaterials || 0) + (u.ipAssets || 0),
  }));
  const yearlyTrend = analytics?.yearlyTrend || [];
  const comparisonUnits = analytics?.comparisonUnits || [];
  const facultyFiveYearGrowth = analytics?.facultyFiveYearGrowth || [];
  const majorDistribution = (analytics?.majorDistribution || []).slice(0, 10);
  const lecturerQuotaWarnings = analytics?.lecturerQuotaWarnings || [];
  const quotaTargetYear = analytics?.quotaTargetYear || '2026-2027';
  const portfolioRaw = analytics?.portfolioComposition || [];
  const portfolioTotal = portfolioRaw.reduce((acc, item) => acc + (item.value || 0), 0);
  const chartGridColor = isDark ? '#24325E' : '#E2E8F0';
  const chartAxisTickColor = isDark ? '#CBD5E1' : '#475569';
  const chartSubTickColor = isDark ? '#96A5C8' : '#64748B';
  const chartBarPrimary = isDark ? '#6B80F2' : '#3447A5';
  const chartCursorFill = isDark ? 'rgba(107, 128, 242, 0.12)' : 'rgba(52, 71, 165, 0.06)';

  const portfolioChartData =
    portfolioTotal > 0
      ? portfolioRaw.filter((item) => item.value > 0)
      : [{ key: 'empty', name: 'Chưa có dữ liệu', value: 1, color: isDark ? '#24325E' : '#E2E8F0' }];

  const statusBreakdown = analytics?.statusBreakdown || [];
  const statusTotal = analytics?.statusTotalTrackable || 0;
  const completedRecords =
    statusBreakdown.find((s) => s.key === 'completed')?.value || 0;
  const completionRate =
    statusTotal > 0 ? Math.round((completedRecords / statusTotal) * 100) : 0;

  const peopleDistribution = analytics?.peopleDistribution || [];
  const totalOutputs =
    (counts.projects || 0) +
    (counts.studentProjects || 0) +
    (counts.publicationsTotal || 0) +
    (counts.teachingMaterials || 0) +
    (counts.ipEventsTotal || 0);

  const heroCopy = isStudent
    ? {
        title: `Không gian NCKH & Khởi nghiệp – ${user?.fullName || 'Sinh viên'}`,
        subtitle:
          'Theo dõi tiến độ đề tài NCKH sinh viên, xác nhận kinh phí hỗ trợ 2 phía, bài báo đồng tác giả và các thông báo học thuật mới nhất.',
      }
    : isLecturer
      ? {
          title: `Không gian Học thuật & Giờ NCKH – ${user?.fullName || 'Giảng viên'}`,
          subtitle:
            'Quản lý đề tài tham gia, hướng dẫn NCKH sinh viên, công bố khoa học, giáo trình, xác nhận giải ngân kinh phí và theo dõi định mức giờ NCKH cá nhân.',
        }
      : isFacultyLeader
        ? {
            title: `Bảng Điều hành KHCN – ${user?.unit?.name || 'Cấp Khoa / Viện'}`,
            subtitle:
              'Tổng hợp sản lượng đề tài, công bố khoa học, giáo trình, giờ NCKH đội ngũ giảng viên và xuất báo cáo hành chính thuộc phạm vi đơn vị.',
          }
        : isAdmin
          ? {
              title: 'Trung tâm Điều hành & Quản trị Hệ thống NCKH VHB',
              subtitle:
                'Giám sát toàn diện sản lượng KHCN, chốt giờ quy đổi, duyệt chi giải ngân 2 phía, quản trị phân quyền và sao lưu dữ liệu toàn Trường Đại học Victoria Hòa Bình.',
            }
          : {
              title: 'Trung tâm Nghiệp vụ & Thống kê NCKH VHB',
              subtitle:
                'Điều hành hồ sơ đề tài, công bố khoa học, giáo trình, hội đồng nghiệm thu, giải ngân kinh phí và tổng hợp báo cáo Phòng QLKH & Xuất bản.',
            };

  // 4 Thẻ KPI cô đọng, tùy biến đúng chức năng & đường dẫn được phép của từng vai trò
  const executiveKpis = isStudent
    ? [
        {
          id: 'stu-projects',
          label: 'Đề tài NCKH & Khởi nghiệp',
          total: counts.studentProjects ?? 0,
          badge: 'ĐỀ TÀI SV',
          icon: GraduationCap,
          accentBg: 'bg-accent-soft',
          accentText: 'text-primary',
          accentBar: 'from-[#3447A5] to-[#5B6FD6]',
          primaryPath: '/nckh-sinh-vien',
          metrics: [
            { label: 'Đề tài nhóm tham gia', value: counts.studentProjects ?? 0, to: '/nckh-sinh-vien' },
            { label: 'Sắp / Quá hạn', value: deadlineAlerts.length, to: '/nckh-sinh-vien' },
          ],
        },
        {
          id: 'stu-disbursements',
          label: 'Kinh phí & Giải ngân SV',
          total:
            (counts.pendingDisbursementConfirmCount ?? 0) +
            (counts.pendingDisbursementApprovalCount ?? 0),
          badge: 'CHI PHÍ SV',
          icon: Wallet,
          accentBg: 'bg-amber-50 dark:bg-amber-500/18',
          accentText: 'text-amber-700 dark:text-amber-300',
          accentBar: 'from-amber-500 to-orange-500',
          primaryPath: '/nckh-sinh-vien?type=disbursements',
          metrics: [
            {
              label: 'Chờ xác nhận nhận tiền',
              value: counts.pendingDisbursementConfirmCount ?? 0,
              to: '/nckh-sinh-vien?type=disbursements',
            },
            {
              label: 'Đơn đang chờ duyệt',
              value: counts.pendingDisbursementApprovalCount ?? 0,
              to: '/nckh-sinh-vien?type=disbursements',
            },
          ],
        },
        {
          id: 'stu-publications',
          label: 'Bài báo & Kỷ yếu tham gia',
          total: counts.publicationsTotal ?? 0,
          badge: 'CÔNG BỐ',
          icon: BookOpenText,
          accentBg: 'bg-teal-50 dark:bg-teal-500/18',
          accentText: 'text-teal-700 dark:text-teal-300',
          accentBar: 'from-teal-600 to-cyan-500',
          primaryPath: '/cong-bo',
          metrics: [
            { label: 'Bài báo Tạp chí', value: counts.journals ?? 0, to: '/cong-bo?type=journal' },
            { label: 'Kỷ yếu Hội thảo', value: counts.proceedings ?? 0, to: '/cong-bo?type=proceeding' },
          ],
        },
        {
          id: 'stu-docs',
          label: 'Thông báo & Thể lệ NCKH',
          total: counts.documents ?? 0,
          badge: 'VĂN BẢN',
          icon: FileText,
          accentBg: 'bg-blue-50 dark:bg-sky-500/18',
          accentText: 'text-blue-700 dark:text-sky-300',
          accentBar: 'from-blue-600 to-sky-500',
          primaryPath: '/van-ban',
          metrics: [
            { label: 'Văn bản & Biểu mẫu', value: counts.documents ?? 0, to: '/van-ban' },
            { label: 'Minh chứng đã tải', value: counts.attachments ?? 0, to: '/nckh-sinh-vien' },
          ],
        },
      ]
    : [
        {
          id: 'projects',
          label: isLecturer ? 'Đề tài GV & HD Sinh viên' : 'Đề tài Giảng viên & SV',
          total: (counts.projects ?? 0) + (counts.studentProjects ?? 0),
          badge: 'ĐỀ TÀI NCKH',
          icon: FolderKanban,
          accentBg: 'bg-accent-soft',
          accentText: 'text-primary',
          accentBar: 'from-[#3447A5] to-[#5B6FD6]',
          primaryPath: '/de-tai',
          metrics: [
            {
              label: isLecturer ? 'Đề tài GV tham gia' : 'Đề tài NCKH Giảng viên',
              value: counts.projects ?? 0,
              to: '/de-tai',
            },
            {
              label: isLecturer ? 'Hướng dẫn NCKH SV' : 'Đề tài NCKH Sinh viên',
              value: counts.studentProjects ?? 0,
              to: '/nckh-sinh-vien',
            },
          ],
        },
        {
          id: 'publications',
          label: 'Công bố & Giáo trình',
          total: (counts.publicationsTotal ?? 0) + (counts.teachingMaterials ?? 0),
          badge: 'CÔNG BỐ & SÁCH',
          icon: BookOpenText,
          accentBg: 'bg-teal-50 dark:bg-teal-500/18',
          accentText: 'text-teal-700 dark:text-teal-300',
          accentBar: 'from-teal-600 to-cyan-500',
          primaryPath: '/cong-bo',
          metrics: [
            {
              label: 'Tạp chí & Kỷ yếu',
              value: counts.publicationsTotal ?? 0,
              to: '/cong-bo',
            },
            {
              label: 'Giáo trình & Sách',
              value: counts.teachingMaterials ?? 0,
              to: '/tai-lieu-giang-day',
            },
          ],
        },
        {
          id: 'ip-groups',
          label: 'SHTT, Sự kiện & Nhóm NC',
          total: (counts.ipEventsTotal ?? 0) + (counts.researchGroups ?? 0),
          badge: 'SHTT & NHÓM',
          icon: Award,
          accentBg: 'bg-violet-50 dark:bg-violet-500/18',
          accentText: 'text-violet-700 dark:text-violet-300',
          accentBar: 'from-violet-600 to-indigo-500',
          primaryPath: '/shtt-trien-lam',
          metrics: [
            { label: 'SHTT & Triển lãm', value: counts.ipEventsTotal ?? 0, to: '/shtt-trien-lam' },
            { label: 'Nhóm nghiên cứu', value: counts.researchGroups ?? 0, to: '/nhom-nghien-cuu' },
          ],
        },
        isLecturer
          ? {
              id: 'lecturer-hours-docs',
              label: 'Giờ NCKH & Văn bản KHCN',
              total: counts.convertedHoursTotal ?? 0,
              badge: 'GIỜ NCKH',
              icon: Calculator,
              accentBg: 'bg-blue-50 dark:bg-sky-500/18',
              accentText: 'text-blue-700 dark:text-sky-300',
              accentBar: 'from-blue-600 to-sky-500',
              primaryPath: '/quy-doi-bao-cao',
              metrics: [
                {
                  label: `${counts.convertedPointsTotal ?? 0} điểm KHCN đã chốt`,
                  value: `${counts.convertedHoursTotal ?? 0}h`,
                  to: '/quy-doi-bao-cao',
                },
                { label: 'Văn bản & Biểu mẫu', value: counts.documents ?? 0, to: '/van-ban' },
              ],
            }
          : {
              id: 'people-docs',
              label: isFacultyLeader ? 'Nhân sự Khoa & Văn bản' : 'Nhân sự & Văn bản KHCN',
              total: counts.peopleTotal ?? 0,
              badge: 'NHÂN SỰ & VB',
              icon: UserCheck,
              accentBg: 'bg-blue-50 dark:bg-sky-500/18',
              accentText: 'text-blue-700 dark:text-sky-300',
              accentBar: 'from-blue-600 to-sky-500',
              primaryPath: '/ho-so-nhan-su',
              metrics: [
                {
                  label: `${counts.lecturers ?? 0} GV · ${counts.experts ?? 0} CG · ${counts.students ?? 0} SV`,
                  value: counts.peopleTotal ?? 0,
                  to: '/ho-so-nhan-su',
                },
                { label: 'Văn bản quản lý', value: counts.documents ?? 0, to: '/van-ban' },
              ],
            },
      ];

  // Thông số vòng tròn SVG hiển thị tỷ lệ nghiệm thu trên Hero Banner
  const ringRadius = 30;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (completionRate / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Executive Royal Indigo Hero Banner */}
      <section
        aria-label="Tổng quan hệ thống NCKH VHB"
        className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#141B45] via-[#1C2766] to-[#2B3B96] text-white p-5 sm:p-7 shadow-[0_12px_32px_-12px_rgba(20,27,69,0.45)]"
      >
        {/* Họa tiết vòng tròn đồng tâm lấy cảm hứng từ nhận diện VHB */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 w-80 h-80 sm:w-96 sm:h-96 text-white/[0.06]"
          viewBox="0 0 400 400"
          fill="none"
        >
          <circle cx="260" cy="140" r="110" stroke="currentColor" strokeWidth="24" />
          <circle cx="260" cy="140" r="175" stroke="currentColor" strokeWidth="16" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-sm text-xs text-indigo-100">
              {error ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <span className="text-rose-200 font-medium">{error.message}</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  {isPersonalScope ? (
                    <span>
                      Đơn vị: <strong className="text-white">{user?.unit?.name || 'ĐH Victoria Hòa Bình'}</strong> ·{' '}
                      Phạm vi: <strong className="text-white">Hồ sơ cá nhân</strong>
                    </span>
                  ) : isFacultyLeader ? (
                    <span>
                      Phạm vi quản lý: <strong className="text-white">{user?.unit?.name || 'Khoa / Viện'}</strong> ·{' '}
                      <strong className="text-white">{counts.peopleTotal ?? 0}</strong> nhân sự Khoa
                    </span>
                  ) : (
                    <span>
                      Trạng thái: <strong className="text-white">{health?.mongodb?.state === 'connected' ? 'Trực tuyến ổn định' : 'Đang kết nối'}</strong> ·{' '}
                      <strong className="text-white">{counts.units ?? 0}</strong> đơn vị ·{' '}
                      <strong className="text-white">{counts.catalogs ?? 0}</strong> danh mục chuẩn
                    </span>
                  )}
                </>
              )}
            </div>

            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                {heroCopy.title}
              </h1>
              <p className="text-xs sm:text-sm text-indigo-100/85 mt-1 leading-relaxed">
                {heroCopy.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-2.5 py-1 text-xs text-white">
                <CalendarRange className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <label htmlFor="dashboard-academic-year" className="sr-only">
                  Chọn năm học thống kê
                </label>
                <select
                  id="dashboard-academic-year"
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setQuotaPage(1);
                  }}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer pr-1"
                >
                  {DASHBOARD_ACADEMIC_YEARS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-slate-900 bg-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={RefreshCw}
                loading={isFetching}
                onClick={refetchAll}
                className="bg-white text-[#141B45] border border-white hover:bg-indigo-50 hover:text-[#141B45] dark:bg-white dark:text-[#141B45] dark:hover:bg-indigo-50 dark:hover:text-[#141B45] shadow-sm"
              >
                Làm mới số liệu
              </Button>
              {canExport && (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={FileText}
                  onClick={() => setReportModalOpen(true)}
                  className="bg-emerald-500/20 text-white border border-emerald-300/35 hover:bg-emerald-500/30 hover:text-white"
                >
                  {isFacultyLeader
                    ? 'Xuất Báo cáo Hành chính Khoa'
                    : 'Xuất Báo cáo Hành chính (Word / PDF)'}
                </Button>
              )}
              {canViewConversions && (
                <Link to="/quy-doi-bao-cao">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={FileSpreadsheet}
                    className="bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:text-white"
                  >
                    {isLecturer
                      ? 'Giờ NCKH của tôi'
                      : isFacultyLeader
                        ? 'Tổng hợp Giờ NCKH Khoa'
                        : 'Quy đổi & Xuất báo cáo'}
                  </Button>
                </Link>
              )}
              {isLecturer && (
                <Link to="/de-tai?cat=disbursements">
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={Wallet}
                    className="bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:text-white"
                  >
                    Đề tài &amp; Giải ngân của tôi
                  </Button>
                </Link>
              )}
              {isStudent && (
                <>
                  <Link to="/nckh-sinh-vien">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={GraduationCap}
                      className="bg-emerald-500/20 text-white border border-emerald-300/35 hover:bg-emerald-500/30 hover:text-white"
                    >
                      Đề tài NCKH của tôi
                    </Button>
                  </Link>
                  <Link to="/nckh-sinh-vien?type=disbursements">
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={Wallet}
                      className="bg-white/10 text-white border border-white/20 hover:bg-white/20 hover:text-white"
                    >
                      Xác nhận Kinh phí SV
                    </Button>
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Khối chỉ số tổng hợp Glassmorphism co dãn linh hoạt */}
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-3 sm:gap-5 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md p-4 sm:px-5 shrink-0">
            <div className="flex items-center gap-3 pr-2 sm:border-r sm:border-white/15">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 72 72">
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="36"
                    cy="36"
                    r={ringRadius}
                    fill="none"
                    stroke="#6EE7B7"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-700 ease-out"
                  />
                </svg>
                <span className="absolute text-xs font-bold text-white tabular-nums">
                  {completionRate}%
                </span>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold">
                  Nghiệm thu
                </p>
                <p className="text-sm font-bold text-white mt-0.5">
                  {completedRecords}/{statusTotal} hồ sơ
                </p>
                <p className="text-[11px] text-indigo-200/80">Đã hoàn thành</p>
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold">
                Tổng sản phẩm KHCN
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-white tabular-nums">
                  {totalOutputs}
                </span>
                <span className="text-xs text-emerald-300 font-medium inline-flex items-center gap-0.5">
                  <Sparkles className="w-3 h-3" /> {counts.attachments ?? 0} minh chứng
                </span>
              </div>
              <p className="text-[11px] text-indigo-200/80">
                {isStudent ? (
                  <>
                    <strong className="text-white">{counts.pendingDisbursementConfirmCount ?? 0}</strong> đợt chờ xác nhận nhận tiền
                  </>
                ) : (
                  <>
                    <strong className="text-white">{counts.convertedHoursTotal ?? 0}</strong> giờ chuẩn đã chốt
                    {!isPersonalScope ? ` · ${completedModulesCount}/11 phân hệ` : ''}
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* THANH TRẠNG THÁI ĐỢT TIẾP NHẬN ĐỀ XUẤT TRỰC TUYẾN & TRA CỨU XÁC THỰC QR */}
      {proposalWindow && (
        <Card
          className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 border ${
            !proposalWindow.canSubmit
              ? 'border-rose-200 bg-rose-50/55 dark:border-rose-400/30 dark:bg-rose-500/10'
              : proposalWindow.isLate
                ? 'border-amber-200 bg-amber-50/55 dark:border-amber-400/30 dark:bg-amber-500/10'
                : 'border-primary/25 bg-accent-soft/45'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                !proposalWindow.canSubmit
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                  : 'bg-primary/12 text-primary'
              }`}
            >
              <Clock className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-heading">{proposalWindow.windowName}</span>
                <Badge
                  variant={
                    !proposalWindow.canSubmit
                      ? 'danger'
                      : proposalWindow.isLate
                        ? 'warning'
                        : 'success'
                  }
                >
                  {!proposalWindow.canSubmit
                    ? proposalWindow.state === 'upcoming'
                      ? 'Chưa tới giờ mở cổng'
                      : 'Đã đóng đợt nhận hồ sơ'
                    : proposalWindow.isLate
                      ? 'Đang nhận bổ sung sau hạn'
                      : proposalWindow.remainingMs !== null
                        ? formatRemainingDurationVN(proposalWindow.remainingMs)
                        : 'Đang mở nhận hồ sơ'}
                </Badge>
              </div>
              <p className="text-muted-foreground truncate mt-0.5">{proposalWindow.message}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link to="/xac-thuc">
              <Button size="sm" variant="outline" leftIcon={QrCode}>
                Tra cứu Xác thực QR
              </Button>
            </Link>
            {(proposalWindow.canSubmit || isManagerScope) && (
              <Link to={isStudent ? '/nckh-sinh-vien' : '/de-tai'}>
                <Button size="sm" leftIcon={Send}>
                  {isStudent ? 'Đăng ký Đề tài SV' : 'Đề xuất Đề tài NCKH'}
                </Button>
              </Link>
            )}
          </div>
        </Card>
      )}

      {/* 4 Thẻ KPI Cô đọng, Ổn định Bố cục */}
      <section aria-label="4 Nhóm chỉ số KPI cốt lõi" className="vhb-stagger-passthrough">
        <div
          style={{ '--stagger-base': '90ms' }}
          className="vhb-stagger-grid grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          {executiveKpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card
                key={kpi.id}
                className="group relative overflow-hidden p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-primary/35"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${kpi.accentBar}`}
                  aria-hidden="true"
                />

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono font-semibold text-muted-foreground">
                      {kpi.badge}
                    </span>
                    <h2 className="text-sm font-bold text-heading mt-0.5">{kpi.label}</h2>
                  </div>
                  <Link
                    to={kpi.primaryPath}
                    aria-label={`Mở phân hệ ${kpi.label}`}
                    className={`w-10 h-10 rounded-xl ${kpi.accentBg} ${kpi.accentText} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}
                  >
                    <Icon className="w-5 h-5" />
                  </Link>
                </div>

                <div className="flex items-baseline justify-between">
                  <p className="text-3xl font-extrabold text-heading tabular-nums tracking-tight">
                    {isLoading ? '—' : kpi.total}
                  </p>
                  <Link
                    to={kpi.primaryPath}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    Chi tiết
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="pt-3 border-t border-border/70 grid grid-cols-2 gap-2">
                  {kpi.metrics.map((m) => (
                    <Link
                      key={m.label}
                      to={m.to}
                      className="rounded-lg bg-surface-subtle hover:bg-accent-soft px-2.5 py-1.5 transition-colors border border-border/50"
                    >
                      <p className="text-xs font-bold text-heading tabular-nums">{m.value}</p>
                      <p className="text-[11px] text-muted-foreground truncate" title={m.label}>
                        {m.label}
                      </p>
                    </Link>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Cảnh báo Đề tài / Giáo trình sắp đến hạn (<= 30 ngày) hoặc quá hạn nghiệm thu */}
      {deadlineAlerts.length > 0 && (
        <section aria-label="Cảnh báo tiến độ nghiệm thu">
          <Card className="border-amber-300/90 dark:border-amber-400/30 bg-gradient-to-r from-amber-50/90 via-white to-rose-50/60 dark:from-[#1E1C38] dark:via-[#141C3A] dark:to-[#241830] p-4 sm:px-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <h2 className="text-sm font-bold text-heading">
                  Cảnh báo Tiến độ Nghiệm thu ({deadlineAlerts.length} hồ sơ cần chú ý)
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {counts.overdueCount > 0 && (
                  <Badge variant="danger">{counts.overdueCount} quá hạn nghiệm thu</Badge>
                )}
                {counts.dueSoonCount > 0 && (
                  <Badge variant="warning">{counts.dueSoonCount} sắp đến hạn (≤ 30 ngày)</Badge>
                )}
                {isManagerScope && (
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={Mail}
                    loading={sendingDeadlineEmail}
                    onClick={handleSendDeadlineReminders}
                  >
                    Gửi Email nhắc hạn (SMTP)
                  </Button>
                )}
                {isManagerScope && (counts.pendingDisbursementConfirmCount || 0) > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={Wallet}
                    loading={sendingDisburseEmail}
                    onClick={handleSendDisbursementReminders}
                  >
                    Nhắc xác nhận KP ({counts.pendingDisbursementConfirmCount})
                  </Button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {deadlineAlerts.slice(0, 6).map((item) => {
                const isOverdue = item.severity === 'overdue';
                return (
                  <Link
                    key={`${item.moduleCode}-${item._id}`}
                    to={item.path}
                    className={`rounded-xl border px-3.5 py-2.5 bg-card hover:shadow-xs transition-all flex items-start justify-between gap-2.5 ${
                      isOverdue
                        ? 'border-rose-200 dark:border-rose-400/30 hover:border-rose-400'
                        : 'border-amber-200 dark:border-amber-400/30 hover:border-amber-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-primary">
                          {item.code}
                        </span>
                        <span className="text-[10.5px] text-muted-foreground">
                          · Hạn {formatDateVN(item.endDate)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-heading line-clamp-1 mt-0.5">
                        {item.title}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                        isOverdue
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      {isOverdue
                        ? `Trễ ${Math.abs(item.daysRemaining)} ngày`
                        : item.daysRemaining === 0
                          ? 'Hôm nay'
                          : `Còn ${item.daysRemaining} ngày`}
                    </span>
                  </Link>
                );
              })}
            </div>
          </Card>
        </section>
      )}

      {/* Khu vực Biểu đồ Phân tích Tương tác (Recharts Responsive) */}
      <section
        aria-label="Biểu đồ phân tích dữ liệu KHCN"
        style={{ '--stagger-base': '330ms' }}
        className="vhb-stagger-passthrough vhb-stagger-grid grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch"
      >
        {/* Biểu đồ chính: Cột nhóm theo Đơn vị & Đường miền theo Năm */}
        <Card className="xl:col-span-8 flex flex-col">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-accent-soft text-primary flex items-center justify-center shrink-0">
                {effectiveChartTab === 'unit' ? (
                  <BarChart3 className="w-4 h-4" />
                ) : (
                  <TrendingUp className="w-4 h-4" />
                )}
              </div>
              <div>
                <h2 className="text-sm font-bold text-heading">
                  {effectiveChartTab === 'unit'
                    ? 'Phân bổ Sản lượng KHCN theo Đơn vị (Khoa / Viện)'
                    : effectiveChartTab === 'fiveYear'
                      ? 'Đối sánh Tăng trưởng 5 Năm (2022–2027) giữa các Khoa'
                      : effectiveChartTab === 'majors'
                        ? 'Quy mô Sinh viên theo Ngành Đào tạo (Top Ngành trên Hệ thống)'
                        : isPersonalScope
                          ? 'Xu hướng Sản phẩm Nghiên cứu của tôi theo Năm'
                          : isFacultyLeader
                            ? `Xu hướng 5 Năm Sản phẩm KHCN – ${user?.unit?.name || 'Khoa'}`
                            : 'Xu hướng Phát triển Sản phẩm KHCN 5 Năm (2022–2027)'}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {effectiveChartTab === 'unit'
                    ? 'So sánh số lượng đề tài, công bố khoa học và giáo trình/SHTT giữa các đơn vị'
                    : effectiveChartTab === 'fiveYear'
                      ? 'So sánh trực quan tổng sản phẩm KHCN của 5 Khoa qua từng năm học (2022–2027)'
                      : effectiveChartTab === 'majors'
                        ? 'Thống kê trực tiếp từ danh sách 1.364 sinh viên thuộc 22 ngành đào tạo'
                        : 'Theo dõi đà tăng trưởng hồ sơ nghiên cứu & xuất bản qua 5 năm học'}
                </p>
              </div>
            </div>

            {!isPersonalScope && (
              <div
                role="tablist"
                aria-label="Chế độ xem biểu đồ sản lượng"
                className="inline-flex flex-wrap rounded-xl bg-muted p-1 self-start sm:self-auto shrink-0 gap-0.5"
              >
                {canFilterByUnit && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveChartTab === 'unit'}
                    onClick={() => setChartTab('unit')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      effectiveChartTab === 'unit'
                        ? 'bg-card text-heading shadow-xs'
                        : 'text-muted-foreground hover:text-heading'
                    }`}
                  >
                    Theo Khoa
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveChartTab === 'trend'}
                  onClick={() => setChartTab('trend')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveChartTab === 'trend'
                      ? 'bg-card text-heading shadow-xs'
                      : 'text-muted-foreground hover:text-heading'
                  }`}
                >
                  Xu hướng 5 năm
                </button>
                {canFilterByUnit && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={effectiveChartTab === 'fiveYear'}
                    onClick={() => setChartTab('fiveYear')}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      effectiveChartTab === 'fiveYear'
                        ? 'bg-card text-heading shadow-xs'
                        : 'text-muted-foreground hover:text-heading'
                    }`}
                  >
                    Đối sánh 5 Khoa
                  </button>
                )}
                <button
                  type="button"
                  role="tab"
                  aria-selected={effectiveChartTab === 'majors'}
                  onClick={() => setChartTab('majors')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveChartTab === 'majors'
                      ? 'bg-card text-heading shadow-xs'
                      : 'text-muted-foreground hover:text-heading'
                  }`}
                >
                  Ngành SV
                </button>
              </div>
            )}
          </CardHeader>

          <CardBody className="flex-1 flex flex-col justify-center min-h-[300px] sm:min-h-[340px]">
            {isLoading ? (
              <div className="py-12 flex justify-center text-primary">
                <Spinner />
              </div>
            ) : effectiveChartTab === 'unit' ? (
              <div className="w-full h-[280px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={byUnitData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                    barGap={4}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                    <XAxis
                      dataKey="unitCode"
                      tick={{ fill: chartAxisTickColor, fontSize: 12, fontWeight: 600 }}
                      axisLine={{ stroke: chartGridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chartSubTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={<UnitChartTooltip />}
                      cursor={{ fill: chartCursorFill }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: chartAxisTickColor }}
                      iconType="circle"
                    />
                    <Bar
                      dataKey="projects"
                      name="Đề tài (GV & SV)"
                      fill={chartBarPrimary}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="publications"
                      name="Công bố khoa học"
                      fill="#0D9488"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="materialsAndIp"
                      name="Giáo trình & SHTT"
                      fill="#7C3AED"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={28}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : effectiveChartTab === 'fiveYear' ? (
              <div className="w-full h-[280px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={facultyFiveYearGrowth}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                    barGap={3}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                    <XAxis
                      dataKey="academicYear"
                      tick={{ fill: chartAxisTickColor, fontSize: 12, fontWeight: 600 }}
                      axisLine={{ stroke: chartGridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chartSubTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<UnitChartTooltip />} cursor={{ fill: chartCursorFill }} />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: chartAxisTickColor }}
                      iconType="circle"
                    />
                    {comparisonUnits.map((fu, idx) => (
                      <Bar
                        key={fu.code}
                        dataKey={fu.code}
                        name={`${fu.code} (${fu.name.replace(/^Khoa\s+/i, '')})`}
                        fill={FACULTY_SERIES_COLORS[idx % FACULTY_SERIES_COLORS.length]}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={22}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : effectiveChartTab === 'majors' ? (
              <div className="w-full h-[280px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={majorDistribution}
                    layout="vertical"
                    margin={{ top: 6, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={chartGridColor} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: chartSubTickColor, fontSize: 11 }}
                      axisLine={{ stroke: chartGridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="major"
                      width={150}
                      tick={{ fill: chartAxisTickColor, fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<UnitChartTooltip />} cursor={{ fill: chartCursorFill }} />
                    <Bar
                      dataKey="studentCount"
                      name="Số sinh viên"
                      fill={chartBarPrimary}
                      radius={[0, 6, 6, 0]}
                      maxBarSize={20}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="w-full h-[280px] sm:h-[310px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={yearlyTrend}
                    margin={{ top: 10, right: 16, left: -16, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="gradProjects" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={chartBarPrimary} stopOpacity={0.36} />
                        <stop offset="95%" stopColor={chartBarPrimary} stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="gradPubs" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#14B8A6" stopOpacity={0.03} />
                      </linearGradient>
                      <linearGradient id="gradMaterials" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={chartGridColor} />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: chartAxisTickColor, fontSize: 12, fontWeight: 600 }}
                      axisLine={{ stroke: chartGridColor }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: chartSubTickColor, fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<UnitChartTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: chartAxisTickColor }}
                      iconType="circle"
                    />
                    <Area
                      type="monotone"
                      dataKey="projects"
                      name="Đề tài (GV & SV)"
                      stroke={chartBarPrimary}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gradProjects)"
                    />
                    <Area
                      type="monotone"
                      dataKey="publications"
                      name="Công bố khoa học"
                      stroke="#0D9488"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gradPubs)"
                    />
                    <Area
                      type="monotone"
                      dataKey="materialsAndIp"
                      name="Giáo trình & SHTT"
                      stroke="#7C3AED"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#gradMaterials)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Biểu đồ Donut: Cơ cấu Danh mục Sản phẩm KHCN */}
        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-accent-soft text-primary flex items-center justify-center shrink-0">
                <PieChartIcon className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-heading">Cơ cấu Danh mục KHCN</h2>
                <p className="text-xs text-muted-foreground">Tỷ trọng theo từng loại hình sản phẩm</p>
              </div>
            </div>
          </CardHeader>

          <CardBody className="flex-1 flex flex-col justify-between gap-4">
            <div className="relative w-full h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={portfolioChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="58%"
                    outerRadius="84%"
                    paddingAngle={portfolioTotal > 0 ? 3 : 0}
                    strokeWidth={0}
                  >
                    {portfolioChartData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  {portfolioTotal > 0 && <Tooltip content={<PortfolioTooltip />} />}
                </PieChart>
              </ResponsiveContainer>

              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-extrabold text-heading tabular-nums">
                  {portfolioTotal}
                </span>
                <span className="text-[11px] font-medium text-muted-foreground">Hồ sơ KHCN</span>
              </div>
            </div>

            <ul className="space-y-2 text-xs border-t border-border/70 pt-3">
              {portfolioRaw.map((item) => {
                const pct =
                  portfolioTotal > 0 ? Math.round((item.value / portfolioTotal) * 100) : 0;
                return (
                  <li key={item.key} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-foreground font-medium truncate">{item.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span className="font-bold text-heading">{item.value}</span>
                      <span className="text-[11px] text-muted-foreground w-9 text-right">
                        ({pct}%)
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </CardBody>
        </Card>
      </section>

      {/* Hàng phân tích thứ 2: Trạng thái nghiệm thu & Nhật ký / Tiến độ phân hệ */}
      <section
        style={{ '--stagger-base': '470ms' }}
        className="vhb-stagger-passthrough vhb-stagger-grid grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
      >
        {/* Cột trái: Tiến độ Nghiệm thu & Cơ cấu Nhân sự */}
        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-bold text-heading">
                Trạng thái Hồ sơ &amp; Đội ngũ Nghiên cứu
              </h2>
            </div>
            <Badge variant="indigo">{statusTotal} hồ sơ theo dõi</Badge>
          </CardHeader>

          <CardBody className="space-y-5 flex-1 flex flex-col justify-between">
            <div className="space-y-3.5">
              {/* Thanh Stacked Bar tổng hợp */}
              <div
                className="w-full h-3 rounded-full bg-muted overflow-hidden flex"
                aria-label="Thanh tỷ lệ trạng thái hồ sơ"
              >
                {statusBreakdown.map((st) => {
                  const widthPct = statusTotal > 0 ? (st.value / statusTotal) * 100 : 0;
                  if (widthPct <= 0) return null;
                  return (
                    <div
                      key={st.key}
                      style={{ width: `${widthPct}%`, backgroundColor: st.color }}
                      title={`${st.name}: ${st.value}`}
                      className="h-full transition-all duration-500"
                    />
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {statusBreakdown.map((st) => {
                  const pct = statusTotal > 0 ? Math.round((st.value / statusTotal) * 100) : 0;
                  return (
                    <div key={st.key} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-foreground">{st.name}</span>
                        <span className="font-bold text-heading tabular-nums">
                          {st.value}{' '}
                          <span className="text-muted-foreground font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: st.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Cơ cấu Nhân sự (cho Quản lý) hoặc Tóm tắt Giải ngân & Quy chế (cho GV / SV) */}
            {isPersonalScope ? (
              <div className="pt-4 border-t border-border/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Tiến độ Giải ngân &amp; Quy chế KHCN
                  </span>
                  <Link
                    to={isStudent ? '/nckh-sinh-vien?type=disbursements' : '/de-tai?cat=disbursements'}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Xem đơn chi phí
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-border/80 bg-surface-subtle p-3 text-center">
                    <p className="text-lg font-extrabold tabular-nums text-amber-600 dark:text-amber-300">
                      {counts.pendingDisbursementConfirmCount ?? 0}
                    </p>
                    <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Chờ xác nhận</p>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-surface-subtle p-3 text-center">
                    <p className="text-lg font-extrabold tabular-nums text-primary">
                      {counts.pendingDisbursementApprovalCount ?? 0}
                    </p>
                    <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Đang chờ duyệt</p>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-surface-subtle p-3 text-center">
                    <p className="text-lg font-extrabold tabular-nums text-teal-600 dark:text-teal-300">
                      {counts.documents ?? 0}
                    </p>
                    <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Văn bản KHCN</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-border/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {isFacultyLeader ? 'Đội ngũ Nhân sự Khoa' : 'Cơ cấu Hồ sơ Nhân sự'}
                  </span>
                  <Link
                    to="/ho-so-nhan-su"
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {isFacultyLeader ? 'Xem nhân sự Khoa' : 'Quản lý nhân sự'}
                  </Link>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {peopleDistribution.map((p) => (
                    <div
                      key={p.key}
                      className="rounded-xl border border-border/80 bg-surface-subtle p-3 text-center"
                    >
                      <p
                        className="text-lg font-extrabold tabular-nums"
                        style={{ color: p.color }}
                      >
                        {p.value}
                      </p>
                      <p className="text-[11px] font-medium text-muted-foreground mt-0.5">{p.name}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Cột phải: Tab Nhật ký Hoạt động gần đây (UC15) & Lộ trình 11 Phân hệ (chỉ cho Quản lý) */}
        <Card className="lg:col-span-7 flex flex-col">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-bold text-heading">
                {effectiveFeedTab === 'activity'
                  ? isPersonalScope
                    ? 'Hoạt động Cá nhân gần đây'
                    : 'Nhật ký Hoạt động Hệ thống gần đây'
                  : `Trạng thái Vận hành 11 Phân hệ (${completedModulesCount}/11)`}
              </h2>
            </div>

            {!isPersonalScope && (
              <div className="inline-flex rounded-xl bg-muted p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setFeedTab('activity')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveFeedTab === 'activity'
                      ? 'bg-card text-heading shadow-xs'
                      : 'text-muted-foreground hover:text-heading'
                  }`}
                >
                  Hoạt động gần đây
                </button>
                <button
                  type="button"
                  onClick={() => setFeedTab('roadmap')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                    effectiveFeedTab === 'roadmap'
                      ? 'bg-card text-heading shadow-xs'
                      : 'text-muted-foreground hover:text-heading'
                  }`}
                >
                  11 Phân hệ
                </button>
              </div>
            )}
          </CardHeader>

          <CardBody className="p-0 flex-1 flex flex-col justify-between">
            {effectiveFeedTab === 'activity' ? (
              recentLogs.length === 0 ? (
                <p className="p-8 text-xs text-muted-foreground text-center">
                  Chưa có bản ghi nhật ký hoạt động.
                </p>
              ) : (
                <>
                  <ul className="divide-y divide-border/70">
                    {recentLogs
                      .slice((activityPage - 1) * feedPageSize, activityPage * feedPageSize)
                      .map((log) => (
                        <li
                          key={log._id}
                          className="px-5 py-3 flex items-start gap-3 hover:bg-surface-subtle transition-colors"
                        >
                          <div className="w-8 h-8 rounded-full bg-accent-soft text-primary font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                            {(log.actorFullName || 'U').trim().charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1 text-xs space-y-0.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-heading">
                                {log.actorFullName}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {formatDateTimeVN(log.createdAt)}
                              </span>
                            </div>
                            <p className="text-muted-foreground line-clamp-2">
                              {sanitizeUserFacingText(log.summary)}
                            </p>
                          </div>
                        </li>
                      ))}
                  </ul>
                  <Pagination
                    compact
                    page={activityPage}
                    limit={feedPageSize}
                    total={recentLogs.length}
                    onPageChange={setActivityPage}
                  />
                </>
              )
            ) : (
              <>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {modules
                    .slice((roadmapPage - 1) * 6, roadmapPage * 6)
                    .map((mod) => (
                      <div
                        key={mod.code}
                        className="rounded-xl border border-border/80 bg-surface-subtle px-3.5 py-2.5 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-heading truncate">
                              {mod.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                            {mod.description}
                          </p>
                        </div>
                        {mod.status === 'completed' ? (
                          <Badge variant="success" className="shrink-0">
                            Hoàn thành
                          </Badge>
                        ) : (
                          <Badge variant="neutral" className="shrink-0">
                            Đợt {mod.phase}
                          </Badge>
                        )}
                      </div>
                    ))}
                </div>
                <Pagination
                  compact
                  page={roadmapPage}
                  limit={6}
                  total={modules.length}
                  onPageChange={setRoadmapPage}
                />
              </>
            )}
          </CardBody>
        </Card>
      </section>

      {/* Cảnh báo sớm Giảng viên chưa đủ định mức giờ NCKH (trước kỳ chốt M11) */}
      {isManagerScope && lecturerQuotaWarnings.length > 0 && (
        <section aria-label="Cảnh báo sớm giảng viên thiếu định mức giờ NCKH">
          <Card className="flex flex-col">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-heading">
                    Cảnh báo sớm Giảng viên thiếu Định mức Giờ NCKH ({quotaTargetYear})
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Hỗ trợ Lãnh đạo Khoa và Phòng QLKH&amp;XB đôn đốc công bố / nghiệm thu trước khi khóa sổ chốt giờ cuối năm
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="warning">
                  {lecturerQuotaWarnings.length} giảng viên chưa đạt định mức
                </Badge>
                <Link to={`/quy-doi-bao-cao?year=${quotaTargetYear}`}>
                  <Button size="sm" variant="outline" leftIcon={Calculator}>
                    Mở Bảng Quy đổi Giờ
                  </Button>
                </Link>
              </div>
            </CardHeader>

            <CardBody className="p-0">
              <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {lecturerQuotaWarnings
                  .slice((quotaPage - 1) * quotaPageSize, quotaPage * quotaPageSize)
                  .map((lec) => (
                    <div
                      key={lec.personId}
                      className="rounded-xl border border-border/80 bg-surface-subtle p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-heading truncate">
                            {lec.academicDegree ? `${lec.academicDegree} ` : ''}
                            {lec.fullName}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            <span className="font-mono font-semibold text-primary">{lec.code}</span> ·{' '}
                            {lec.unitName}
                          </p>
                        </div>
                        <Badge variant={lec.achievedHours === 0 ? 'danger' : 'warning'}>
                          Thiếu -{lec.deficitHours}h
                        </Badge>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-muted-foreground">
                            Đã tích lũy: <strong className="text-heading">{lec.achievedHours}h</strong> /{' '}
                            {lec.quotaHours}h ({lec.productCount} SP)
                          </span>
                          <span className="font-bold text-amber-700 dark:text-amber-300 tabular-nums">
                            {lec.completionPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              lec.achievedHours === 0 ? 'bg-rose-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.max(4, lec.completionPct)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
              <Pagination
                compact
                page={quotaPage}
                limit={quotaPageSize}
                total={lecturerQuotaWarnings.length}
                onPageChange={setQuotaPage}
              />
            </CardBody>
          </Card>
        </section>
      )}

      <OfficialReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        initialScope="executive"
        initialUnitId={isFacultyLeader ? user?.unit?._id || '' : ''}
      />
    </div>
  );
}
