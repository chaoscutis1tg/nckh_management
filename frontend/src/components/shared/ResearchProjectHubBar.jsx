import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BriefcaseBusiness,
  Film,
  GraduationCap,
  Layers,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { preloadRouteChunk } from '../../app/routePreloader.js';
import { systemOverviewApi } from '../../features/dashboard/api/system.api.js';
import { useAuthStore } from '../../stores/auth.store.js';

/**
 * Thanh Chuyển đổi Thông minh Không gian Đề tài Nghiên cứu Khoa học Hợp nhất (M04 Giảng viên <-> M05 Sinh viên).
 * - Gộp gọn 1 mục duy nhất "Đề tài Nghiên cứu Khoa học" trên Sidebar.
 * - Hiển thị số lượng hồ sơ trực tiếp theo phạm vi quyền của người đăng nhập.
 * - Tự động khóa an toàn vào cổng Sinh viên (M05) khi đăng nhập bằng tài khoản Sinh viên.
 */
export function ResearchProjectHubBar({ activeModule = 'M04', currentTotal = null }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const role = user?.role || 'lecturer';
  const isStudent = role === 'student';

  const summaryQuery = useQuery({
    queryKey: ['system', 'dashboard', user?._id || 'anon', 'ALL'],
    queryFn: () => systemOverviewApi.getDashboardSummary('ALL'),
    staleTime: 30_000,
  });

  const counts = summaryQuery.data?.data?.counts || {};
  const lecturerCount =
    activeModule === 'M04' && typeof currentTotal === 'number'
      ? currentTotal
      : counts.projects ?? 0;
  const studentCount =
    activeModule === 'M05' && typeof currentTotal === 'number'
      ? currentTotal
      : counts.studentProjects ?? 0;
  const combinedTotal = (counts.projects ?? lecturerCount) + (counts.studentProjects ?? studentCount);
  const pendingDisburse =
    (counts.pendingDisbursementConfirmCount ?? 0) +
    (counts.pendingDisbursementApprovalCount ?? 0);

  if (isStudent) {
    return (
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-r from-accent-soft/80 via-card to-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-heading truncate">
              Cổng Đề tài Nghiên cứu Khoa học &amp; Khởi nghiệp Sinh viên
            </p>
            <p className="text-[11px] text-muted-foreground truncate">
              Hỗ trợ đính kèm và xem trực tiếp Video Demo, Ảnh sản phẩm, PDF Thuyết minh &amp; Google Drive
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-card border border-border text-[11px] font-semibold text-primary">
          <Film className="w-3.5 h-3.5" />
          <span>Hỗ trợ Đa phương tiện 1 chạm</span>
        </span>
      </div>
    );
  }

  const tabs = [
    {
      key: 'M04',
      path: '/de-tai',
      code: 'Giảng viên',
      title: 'Đề tài NCKH Giảng viên',
      subtitle: 'Hợp đồng KH&CN · Thuyết minh 5 mục · Vốn đối ứng & Gia hạn',
      count: lecturerCount,
      icon: BriefcaseBusiness,
    },
    {
      key: 'M05',
      path: '/nckh-sinh-vien',
      code: 'Sinh viên',
      title:
        role === 'lecturer'
          ? 'Đề tài NCKH Sinh viên (Hướng dẫn)'
          : 'Đề tài NCKH & Khởi nghiệp Sinh viên',
      subtitle: 'Nhóm SV theo Lớp/Ngành · GVHD · Giải thưởng & Giấy chứng nhận QR',
      count: studentCount,
      icon: GraduationCap,
    },
  ];

  return (
    <div className="rounded-2xl border border-border bg-card/95 p-1.5 shadow-2xs flex flex-col xl:flex-row xl:items-center justify-between gap-2">
      <div
        role="tablist"
        aria-label="Chuyển đổi nhóm Đề tài Nghiên cứu Khoa học"
        className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 flex-1 min-w-0"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeModule === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onMouseEnter={() => preloadRouteChunk(tab.path)}
              onFocus={() => preloadRouteChunk(tab.path)}
              onClick={() => {
                if (!active) navigate(tab.path);
              }}
              className={`group relative flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition-all cursor-pointer border min-w-0 ${
                active
                  ? 'bg-gradient-to-r from-[#1C2766] via-[#28388F] to-[#3447A5] text-white border-[#3447A5] shadow-[0_4px_14px_rgba(37,50,128,0.20)]'
                  : 'bg-surface-subtle/75 hover:bg-accent-soft/60 text-foreground border-border hover:border-primary/35'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                    active
                      ? 'bg-white/16 text-white ring-1 ring-white/25'
                      : 'bg-card text-primary border border-border'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[12.5px] font-bold truncate ${
                        active ? 'text-white' : 'text-heading'
                      }`}
                    >
                      {tab.title}
                    </span>
                    <span
                      className={`hidden md:inline-block px-1.5 py-0.2 rounded-md font-mono text-[10px] font-bold shrink-0 ${
                        active
                          ? 'bg-white/16 text-indigo-100'
                          : 'bg-card border border-border text-primary'
                      }`}
                    >
                      {tab.code}
                    </span>
                  </div>
                  <p
                    className={`text-[10.5px] truncate ${
                      active ? 'text-indigo-100/90' : 'text-muted-foreground'
                    }`}
                  >
                    {tab.subtitle}
                  </p>
                </div>
              </div>

              <div
                className={`px-2 py-0.5 rounded-lg font-mono text-xs font-extrabold tabular-nums shrink-0 ${
                  active
                    ? 'bg-white text-[#1C2766] shadow-2xs'
                    : 'bg-card border border-border text-primary'
                }`}
              >
                {tab.count}
              </div>
            </button>
          );
        })}
      </div>

      {/* Nhãn thông tin tổng hợp thông minh bên phải */}
      <div className="hidden xl:flex items-center gap-1.5 px-1.5 shrink-0">
        <div className="px-3 py-1.5 rounded-xl bg-surface-subtle border border-border text-[11px] flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="text-muted-foreground">Tổng đề tài:</span>
          <strong className="font-mono font-extrabold text-heading tabular-nums">
            {combinedTotal}
          </strong>
        </div>

        {pendingDisburse > 0 ? (
          <button
            type="button"
            onClick={() =>
              navigate(
                activeModule === 'M05'
                  ? '/nckh-sinh-vien?type=disbursements'
                  : '/de-tai?cat=disbursements'
              )
            }
            className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 dark:bg-amber-500/15 dark:border-amber-400/30 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>{pendingDisburse} đợt giải ngân chờ xử lý</span>
          </button>
        ) : (
          <div className="px-3 py-1.5 rounded-xl bg-accent-soft/70 border border-primary/20 text-[11px] font-semibold text-primary flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>Đa phương tiện 1 chạm</span>
          </div>
        )}
      </div>
    </div>
  );
}
