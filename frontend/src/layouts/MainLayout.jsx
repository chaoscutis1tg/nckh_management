import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Menu,
  X,
  ArrowLeft,
  ArrowRight,
  ChevronsLeft,
  ChevronsRight,
  Settings2,
  ShieldCheck,
  Wallet,
  Search,
  Undo2,
  Scale,
  LayoutDashboard,
  GraduationCap,
  BookOpenText,
  FileText,
} from 'lucide-react';
import {
  getAdminConsoleGroups,
  getNavigationGroupsForRole,
  isAdminConsoleRoute,
  resolveNavInfoForRole,
} from '../config/navigation.js';
import {
  preloadRouteChunk,
  preloadWorkspaceRoutesForPaths,
} from '../app/routePreloader.js';
import { ROLE_LABELS, ROLE_WORKSPACE_LABELS } from '../config/permissions.js';
import { VhbBrandLogo } from '../assets/VhbBrandLogo.jsx';
import { useUiStore } from '../stores/ui.store.js';
import { useAuthStore } from '../stores/auth.store.js';
import { executeUndoApi } from '../lib/httpClient.js';
import { OUTAGE_STATUS } from '../lib/connectionResilience.js';
import { useConnectionStore } from '../stores/connection.store.js';
import { toast } from '../stores/toast.store.js';
import { useUndoStore } from '../stores/undo.store.js';
import { authApi } from '../features/auth/api/auth.api.js';
import { systemOverviewApi } from '../features/dashboard/api/system.api.js';
import { ChangePasswordModal } from '../features/auth/components/ChangePasswordModal.jsx';
import { LegalComplianceModal } from '../components/shared/LegalComplianceModal.jsx';
import {
  HeaderNotificationBell,
  NotificationCenterDrawer,
  WorkspaceAlertStrip,
} from './components/NotificationCenter.jsx';
import { ServerStatusBanner } from './components/ServerStatusBanner.jsx';
import { UserProfileMenu } from './components/UserProfileMenu.jsx';
import { QuickCommandModal } from './components/QuickCommandModal.jsx';
import {
  SessionDeviceModal,
  UserProfileModal,
} from './components/UserWorkspaceDialogs.jsx';

export default function MainLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname, search } = useLocation();
  const {
    sidebarOpen,
    setSidebarOpen,
    sidebarCollapsed,
    toggleSidebarCollapsed,
  } = useUiStore();
  const { user, clearSession } = useAuthStore();
  const mutationStack = useUndoStore((s) => s.mutationStack);
  const routeHistory = useUndoStore((s) => s.routeHistory);
  const isUndoing = useUndoStore((s) => s.isUndoing);
  const pushRoute = useUndoStore((s) => s.pushRoute);
  const undoLast = useUndoStore((s) => s.undoLast);
  const clearUndoAll = useUndoStore((s) => s.clearUndoAll);
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [quickCmdOpen, setQuickCmdOpen] = useState(false);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState(null);
  const connectionStatus = useConnectionStore((s) => s.status);
  const sidebarNavRef = useRef(null);

  // Tự động đồng bộ lại toàn bộ dữ liệu trên màn hình (không làm mất form đang mở) ngay khi máy chủ sống dậy sau sự cố
  useEffect(() => {
    const handleServerRecovered = () => {
      queryClient.invalidateQueries();
    };
    window.addEventListener('vhb:server-recovered', handleServerRecovered);
    return () => {
      window.removeEventListener('vhb:server-recovered', handleServerRecovered);
    };
  }, [queryClient]);

  const canUndoData = mutationStack.length > 0;
  const canBackRoute = routeHistory.length >= 2;
  const canTriggerUndo = canUndoData || canBackRoute;
  const undoButtonTooltip = canUndoData
    ? `Hoàn tác: ${mutationStack[0].description} (Ctrl + Z)`
    : canBackRoute
      ? 'Quay lại màn hình trước đó (Ctrl + Z)'
      : 'Chưa có thao tác hoặc trang trước để hoàn tác (Ctrl + Z)';

  useEffect(() => {
    pushRoute(`${pathname}${search || ''}`);
  }, [pathname, search, pushRoute]);

  useEffect(() => {
    const handleGlobalShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickCmdOpen((prev) => !prev);
        return;
      }

      // Phím tắt Ctrl + Z / Cmd + Z toàn cục (giữ nguyên Ctrl+Z mặc định khi đang gõ trong ô nhập văn bản)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        const target = e.target;
        const tag = target?.tagName ? target.tagName.toUpperCase() : '';
        const isTextInput =
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          Boolean(target?.isContentEditable);
        if (isTextInput) return;

        e.preventDefault();
        useUndoStore.getState().undoLast({
          executeUndoRequest: executeUndoApi,
          navigate,
        });
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [navigate]);

  const summaryQuery = useQuery({
    queryKey: ['system', 'dashboard', user?._id || 'anon', 'ALL'],
    queryFn: () => systemOverviewApi.getDashboardSummary('ALL'),
    refetchInterval: connectionStatus === OUTAGE_STATUS.CONNECTED ? 45_000 : false,
  });
  const counts = summaryQuery.data?.data?.counts || {};
  const recentLogs = summaryQuery.data?.data?.recentLogs || [];
  const deadlineAlerts = summaryQuery.data?.data?.deadlineAlerts || [];
  const disbursementAlerts = summaryQuery.data?.data?.disbursementAlerts || [];
  const notificationCenter = summaryQuery.data?.data?.notificationCenter || null;
  const totalActionAlerts =
    (notificationCenter?.unreadCount ?? 0) ||
    deadlineAlerts.length + disbursementAlerts.length;

  const totalOutputs =
    (counts.projects || 0) +
    (counts.studentProjects || 0) +
    (counts.publicationsTotal || 0) +
    (counts.teachingMaterials || 0) +
    (counts.ipEventsTotal || 0);

  const isAdminConsole =
    user?.role === 'admin' && isAdminConsoleRoute(pathname);

  const activeAdminTab = useMemo(() => {
    if (!isAdminConsole || pathname !== '/he-thong') return '';
    const params = new URLSearchParams(search || '');
    return params.get('tab') || 'health';
  }, [isAdminConsole, pathname, search]);

  const roleNavGroups = useMemo(
    () =>
      isAdminConsole
        ? getAdminConsoleGroups()
        : getNavigationGroupsForRole(user?.role),
    [isAdminConsole, user?.role]
  );

  const currentNavInfo = useMemo(
    () => resolveNavInfoForRole(pathname, user?.role, search),
    [pathname, user?.role, search]
  );

  const headerContextText = useMemo(() => {
    const unitName = user?.unit?.name;
    if (user?.role === 'faculty_leader') {
      return `${unitName || 'Khoa / Viện'} · Quản lý KHCN Cấp Đơn vị`;
    }
    if (user?.role === 'lecturer') {
      return `${unitName || 'ĐH Victoria Hòa Bình'} · Không gian Học thuật Giảng viên`;
    }
    if (user?.role === 'student') {
      return `${unitName || 'ĐH Victoria Hòa Bình'} · Cổng NCKH & Khởi nghiệp Sinh viên`;
    }
    return 'Phòng QLKH & Xuất bản · ĐH Victoria Hòa Bình';
  }, [user?.role, user?.unit?.name]);

  useEffect(() => {
    if (!user?._id || !summaryQuery.data?.data) return;
    const warnKey = `vhb_warn_toasted_${user._id}`;
    try {
      if (sessionStorage.getItem(warnKey)) return;
      const confirmWaiting = counts.pendingDisbursementConfirmCount || 0;
      const approvalWaiting = counts.pendingDisbursementApprovalCount || 0;
      const proposalWaiting = counts.proposalActionCount || 0;
      const dlCount = deadlineAlerts.length;

      if (confirmWaiting > 0 || approvalWaiting > 0 || proposalWaiting > 0 || dlCount > 0) {
        sessionStorage.setItem(warnKey, '1');
        if (confirmWaiting > 0 && (user.role === 'lecturer' || user.role === 'student')) {
          toast.warning(
            `Bạn có ${confirmWaiting} đợt giải ngân kinh phí đề tài đang chờ xác nhận đã nhận tiền (Đối soát 2 phía).`,
            {
              title: 'Chờ xác nhận nhận kinh phí',
              actionLabel: 'Mở thông báo',
              onAction: () => setNotifOpen(true),
            }
          );
        } else if (approvalWaiting > 0 || confirmWaiting > 0) {
          toast.warning(
            `Hiện có ${approvalWaiting} đơn chi phí chờ duyệt/chi và ${confirmWaiting} đợt đang chờ GV/SV xác nhận nhận tiền.`,
            {
              title: 'Nhắc việc Duyệt chi & Giải ngân',
              actionLabel: 'Xem ngay',
              onAction: () => setNotifOpen(true),
            }
          );
        }
        if (proposalWaiting > 0) {
          toast.info(
            `Có ${proposalWaiting} hồ sơ thuyết minh đề xuất đề tài đang cần bạn sơ duyệt / phê duyệt / cập nhật.`,
            {
              title: 'Thuyết minh đề xuất chờ xử lý',
              actionLabel: 'Mở thông báo',
              onAction: () => setNotifOpen(true),
            }
          );
        }
        if (dlCount > 0) {
          toast.warning(
            `Có ${dlCount} hồ sơ đề tài / học liệu sắp đến hạn hoặc quá hạn nghiệm thu cần theo dõi.`,
            {
              title: 'Cảnh báo tiến độ nghiệm thu',
              actionLabel: 'Kiểm tra hạn',
              onAction: () => setNotifOpen(true),
            }
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [
    user?._id,
    user?.role,
    summaryQuery.data,
    counts.pendingDisbursementConfirmCount,
    counts.pendingDisbursementApprovalCount,
    counts.proposalActionCount,
    deadlineAlerts.length,
  ]);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    setNotifOpen(false);
    setHoveredTooltip(null);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarCollapsed) {
      setHoveredTooltip(null);
    }
  }, [sidebarCollapsed]);

  // Tải trước ngầm các trang trong phạm vi quyền khi trình duyệt rảnh để chuyển trang tức thì 0ms
  useEffect(() => {
    const allowedPaths = roleNavGroups.flatMap((g) => g.items.map((it) => it.path));
    if (allowedPaths.includes('/de-tai')) {
      allowedPaths.push('/nckh-sinh-vien');
    }
    preloadWorkspaceRoutesForPaths(allowedPaths);
  }, [roleNavGroups]);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore
    } finally {
      queryClient.clear();
      clearUndoAll();
      clearSession('Bạn đã đăng xuất.');
      navigate('/dang-nhap', { replace: true });
    }
  };

  const handleNavMouseEnter = (e, item) => {
    preloadRouteChunk(item.path);
    if (!sidebarCollapsed || window.innerWidth < 1024) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      title: item.displayTitle || item.title,
      code: item.code,
      top: rect.top + rect.height / 2,
    });
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      {/* Lớp phủ mờ khi mở Sidebar trên Mobile / Tablet */}
      {sidebarOpen && (
        <div
          className="vhb-backdrop-enter fixed inset-0 z-30 bg-[#141B45]/50 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR CỐ ĐỊNH TOÀN CHIỀU CAO MÀN HÌNH (FIXED 100dvh · ỔN ĐỊNH KÍCH THƯỚC & VỊ TRÍ CUỘN) */}
      <aside
        aria-label="Điều hướng phân hệ NCKH VHB"
        onScroll={() => setHoveredTooltip(null)}
        className={`fixed inset-y-0 left-0 z-40 h-dvh w-72 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-[236px] xl:w-[252px] 2xl:w-[276px]'
        } vhb-brand-gradient text-white flex flex-col overflow-hidden overscroll-contain select-none shadow-[4px_0_24px_rgba(20,27,69,0.12)] transition-[width,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full border-[26px] border-white/[0.04]"
        />

        {/* Đầu Sidebar: Logo + Nút thu gọn nhanh */}
        <div
          className={`h-16 px-4 flex items-center border-b border-white/12 shrink-0 relative z-10 ${
            sidebarCollapsed ? 'justify-between lg:justify-center lg:px-2' : 'justify-between'
          }`}
        >
          {/* Mobile luôn hiển thị đầy đủ Logo; Desktop hiển thị compact khi thu gọn */}
          <div className={sidebarCollapsed ? 'lg:hidden min-w-0' : 'min-w-0'}>
            <VhbBrandLogo theme="dark" />
          </div>
          {sidebarCollapsed && (
            <div className="hidden lg:flex items-center justify-center">
              <VhbBrandLogo theme="dark" compact />
            </div>
          )}

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title="Thu gọn thanh điều hướng"
              aria-label="Thu gọn thanh điều hướng"
              className="hidden lg:flex p-1.5 rounded-lg text-indigo-200 hover:text-white hover:bg-white/12 transition-colors shrink-0"
            >
              <ChevronsLeft className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 rounded-lg hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white shrink-0"
            aria-label="Đóng thanh điều hướng"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Danh sách phân hệ theo đúng vai trò đang đăng nhập (hoặc Không gian Điều hành Admin riêng biệt) */}
        {!sidebarCollapsed && user?.role && (
          <div className="px-3.5 pt-3 pb-0.5 shrink-0 relative z-10 space-y-2">
            {isAdminConsole ? (
              <>
                <div className="rounded-xl bg-gradient-to-r from-amber-400/18 via-indigo-400/12 to-white/[0.06] border border-amber-300/30 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300 truncate inline-flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>ADMIN CONSOLE</span>
                    </span>
                    <span className="text-[10px] font-mono text-amber-100/90 shrink-0">
                      {roleNavGroups.reduce((acc, g) => acc + g.items.length, 0)} mục
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-white/95 truncate mt-0.5">
                    Vận hành &amp; Điều hành Hệ thống
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSidebarOpen(false);
                    navigate('/');
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/18 text-white text-xs font-semibold transition-all cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <ArrowLeft className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Về Không gian Nghiệp vụ</span>
                  </span>
                </button>
              </>
            ) : (
              <div className="rounded-xl bg-white/[0.08] border border-white/12 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 truncate">
                    {ROLE_LABELS[user.role] || user.role}
                  </span>
                  <span className="text-[10px] font-mono text-indigo-200/85 shrink-0">
                    {roleNavGroups.reduce((acc, g) => acc + g.items.length, 0)} mục
                  </span>
                </div>
                <p className="text-[11px] font-medium text-indigo-100/85 truncate mt-0.5">
                  {ROLE_WORKSPACE_LABELS[user.role] || 'Không gian NCKH VHB'}
                </p>
              </div>
            )}
          </div>
        )}

        {sidebarCollapsed && isAdminConsole && (
          <div className="hidden lg:flex px-2.5 pt-3 pb-0.5 justify-center shrink-0 relative z-10">
            <button
              type="button"
              onClick={() => navigate('/')}
              title="Quay về Không gian Nghiệp vụ NCKH"
              aria-label="Quay về Không gian Nghiệp vụ NCKH"
              className="w-10 h-10 rounded-xl bg-white/14 hover:bg-white/22 border border-white/20 text-emerald-300 flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </button>
          </div>
        )}

        <nav
          ref={sidebarNavRef}
          onScroll={() => setHoveredTooltip(null)}
          className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain vhb-sidebar-scroll py-3.5 relative z-10 ${
            sidebarCollapsed ? 'px-3 lg:px-2.5 space-y-4 lg:space-y-3' : 'px-3 space-y-4'
          }`}
        >
          {roleNavGroups.map((group, groupIdx) => {
            const visibleItems = group.items;
            if (visibleItems.length === 0) return null;

            return (
              <div key={group.id || group.label}>
                <p
                  className={`px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[#9AA9E4] truncate ${
                    sidebarCollapsed ? 'lg:hidden' : ''
                  }`}
                >
                  {group.displayLabel}
                </p>
                {sidebarCollapsed && groupIdx > 0 && (
                  <div
                    aria-hidden="true"
                    className="hidden lg:block h-px bg-white/12 mx-2.5 mb-2.5"
                  />
                )}

                <ul className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const labelText = item.displayTitle || item.title;
                    const isAdminTabItem = Boolean(item.tabKey && item.basePath === '/he-thong');
                    const forceMatched = isAdminTabItem
                      ? pathname === '/he-thong' && activeAdminTab === item.tabKey
                      : Boolean(item.matchPaths?.includes(pathname));
                    return (
                      <li key={item.path}>
                        <NavLink
                          to={item.path}
                          end={item.path === '/'}
                          onClick={() => setSidebarOpen(false)}
                          onMouseEnter={(e) => handleNavMouseEnter(e, item)}
                          onMouseLeave={() => setHoveredTooltip(null)}
                          aria-label={labelText}
                          className={({ isActive }) => {
                            const active = isAdminTabItem ? forceMatched : isActive || forceMatched;
                            return `group flex items-center rounded-xl text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-white ${
                              sidebarCollapsed
                                ? 'justify-between gap-2 px-3 py-2 lg:justify-center lg:px-0 lg:py-2.5'
                                : 'justify-between gap-2 px-3 py-2'
                            } ${
                              active
                                ? 'bg-white text-[#141B45] font-semibold shadow-[0_4px_14px_rgba(0,0,0,0.16)]'
                                : 'text-slate-100/90 font-medium hover:bg-white/10 hover:text-white'
                            }`;
                          }}
                        >
                          {({ isActive }) => {
                            const active = isAdminTabItem ? forceMatched : isActive || forceMatched;
                            return (
                            <>
                              <span
                                className={`flex items-center min-w-0 ${
                                  sidebarCollapsed ? 'gap-2.5 lg:gap-0' : 'gap-2.5'
                                }`}
                              >
                                <Icon
                                  className={`shrink-0 transition-transform duration-150 group-hover:scale-105 ${
                                    sidebarCollapsed ? 'w-4 h-4 lg:w-5 lg:h-5' : 'w-4 h-4'
                                  } ${
                                    active
                                      ? 'text-primary'
                                      : 'text-indigo-200 group-hover:text-white'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span
                                  className={`whitespace-nowrap truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}
                                >
                                  {labelText}
                                </span>
                              </span>
                            </>
                            );
                          }}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Chân Sidebar: Nút chuyển sang Không gian Điều hành Admin riêng biệt + Pháp lý NĐ 13/2023 + Nút thu gọn */}
        <div className="border-t border-white/12 px-3 py-2 text-[11px] text-slate-300/85 shrink-0 relative z-10 space-y-1.5">
          {user?.role === 'admin' && !isAdminConsole && (
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                navigate('/he-thong?tab=health');
              }}
              title="Mở Không gian Điều hành & Cài đặt Hệ thống (Sidebar riêng)"
              aria-label="Mở Không gian Điều hành và Cài đặt Hệ thống"
              className={`w-full flex items-center rounded-xl py-2 text-xs font-bold bg-gradient-to-r from-amber-400/20 via-indigo-400/15 to-white/10 hover:from-amber-400/30 hover:to-white/18 border border-amber-300/35 text-amber-200 hover:text-white transition-all cursor-pointer shadow-2xs ${
                sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-2.5'
              }`}
            >
              {sidebarCollapsed ? (
                <Settings2 className="w-4.5 h-4.5 text-amber-300" aria-hidden="true" />
              ) : (
                <>
                  <span className="inline-flex items-center gap-2 truncate">
                    <Settings2 className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                    <span className="truncate">Điều hành &amp; Cài đặt Hệ thống</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-amber-200 shrink-0" aria-hidden="true" />
                </>
              )}
            </button>
          )}

          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => {
                setSidebarOpen(false);
                setLegalModalOpen(true);
              }}
              className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-indigo-200/90 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Scale className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="truncate">Pháp lý &amp; Bảo mật NĐ 13/2023</span>
              </span>
              <span className="font-mono text-[10px] text-indigo-200/75">v1.0</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            className={`hidden lg:flex w-full items-center rounded-xl py-1.5 text-xs font-medium text-indigo-100 hover:text-white hover:bg-white/10 transition-colors ${
              sidebarCollapsed ? 'justify-center px-0' : 'justify-between px-2.5'
            }`}
          >
            {sidebarCollapsed ? (
              <ChevronsRight className="w-4 h-4 text-indigo-200" aria-hidden="true" />
            ) : (
              <>
                <span className="inline-flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Thu gọn menu</span>
                </span>
                <ChevronsLeft className="w-3.5 h-3.5 text-indigo-200/85" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Tooltip nổi sắc nét bên phải icon khi Sidebar ở chế độ thu gọn (không bị cắt bởi overflow) */}
      {sidebarCollapsed && hoveredTooltip && (
        <div
          role="tooltip"
          style={{ top: `${hoveredTooltip.top}px` }}
          className="hidden lg:flex fixed left-[88px] -translate-y-1/2 z-50 pointer-events-none items-center gap-2 px-3 py-1.5 rounded-xl bg-[#141B45] text-white text-xs font-semibold shadow-xl border border-white/15"
        >
          <span>{hoveredTooltip.title}</span>
        </div>
      )}

      {/* VÙNG NỘI DUNG BÊN PHẢI: Co dãn tự động theo tỷ lệ màn hình cho cả Laptop 125% (1280-1536px) & Màn hình lớn (1920+) */}
      <div
        className={`min-h-dvh flex flex-col min-w-0 transition-[padding] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-[236px] xl:pl-[252px] 2xl:pl-[276px]'
        }`}
      >
        <header className="h-13.5 sm:h-14 2xl:h-15.5 bg-card border-b border-border/80 px-3 sm:px-4 lg:px-5 2xl:px-7 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-20 lg:static">
          {/* CỤM TRÁI: Breadcrumb Phân hệ đang mở (Mobile mở rộng trọn dòng tiêu đề, ẩn phụ đề dài) */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-border text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary shrink-0"
              aria-label="Mở thanh điều hướng"
            >
              <Menu className="w-4.5 h-4.5 sm:w-5 sm:h-5" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <p className="hidden sm:block text-[10.5px] font-bold uppercase tracking-[0.09em] text-primary truncate">
                {headerContextText}
              </p>
              <div className="flex items-center gap-1.5 sm:gap-2 sm:mt-0.5 min-w-0">
                <p className="text-[13px] sm:text-[14px] font-bold text-heading truncate">
                  {currentNavInfo.title}
                </p>
              </div>
            </div>
          </div>

          {/* CỤM PHẢI: Nút Hoàn tác (Ctrl+Z) + Ô Tìm nhanh (Ctrl+K) + Chuông thông báo + Nút Profile Dropdown */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={!canTriggerUndo || isUndoing}
              onClick={() =>
                undoLast({
                  executeUndoRequest: executeUndoApi,
                  navigate,
                })
              }
              title={undoButtonTooltip}
              aria-label={undoButtonTooltip}
              className={`relative w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-2xl border flex items-center justify-center gap-1.5 transition-all focus-visible:outline-2 focus-visible:outline-primary ${
                canUndoData
                  ? 'border-primary/45 bg-accent-soft/85 hover:bg-accent-soft text-primary cursor-pointer shadow-2xs'
                  : canBackRoute
                    ? 'border-border bg-surface-subtle hover:bg-accent-soft/75 hover:border-primary/40 text-heading cursor-pointer'
                    : 'border-border/70 bg-surface-subtle/50 text-muted-foreground/55 cursor-not-allowed'
              }`}
            >
              <Undo2
                className={`w-4 h-4 shrink-0 ${isUndoing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden xl:inline text-xs font-semibold">
                {canUndoData ? 'Hoàn tác' : 'Quay lại'}
              </span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-card border border-border font-mono text-[10px] font-bold text-primary">
                Ctrl Z
              </kbd>
              {canUndoData && (
                <span className="sm:hidden absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-white text-[9.5px] font-bold flex items-center justify-center ring-2 ring-card">
                  {mutationStack.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuickCmdOpen(true)}
              title="Tìm nhanh phân hệ & thao tác (Ctrl + K)"
              aria-label="Tìm nhanh phân hệ và thao tác (Ctrl + K)"
              className="w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-2xl border border-border bg-surface-subtle hover:bg-accent-soft/80 hover:border-primary/40 text-muted-foreground hover:text-heading flex items-center justify-center sm:justify-start gap-2.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-primary"
            >
              <Search className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline text-xs font-medium pr-0.5 truncate max-w-[115px] 2xl:max-w-none">
                Tìm nhanh...
              </span>
              <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-card border border-border font-mono text-[10px] font-bold text-primary">
                Ctrl K
              </kbd>
            </button>

            <HeaderNotificationBell
              notificationCenter={notificationCenter}
              onClick={() => setNotifOpen(true)}
            />

            {/* Nút Người dùng & Dropdown Profile đồng bộ Sáng / Tối */}
            <UserProfileMenu
              user={user}
              stats={{
                totalOutputs,
                deadlineCount: deadlineAlerts.length,
                notifCount: totalActionAlerts || recentLogs.length,
              }}
              onOpenProfile={() => setProfileModalOpen(true)}
              onOpenChangePassword={() => setChangePwOpen(true)}
              onOpenSession={() => setSessionModalOpen(true)}
              onOpenNotifications={() => setNotifOpen(true)}
              onNavigate={(targetPath) => navigate(targetPath)}
              onLogout={handleLogout}
            />
          </div>
        </header>

        <ServerStatusBanner />

        {pathname === '/' && (
          <WorkspaceAlertStrip
            notificationCenter={notificationCenter}
            userId={user?._id}
            onOpenCenter={() => setNotifOpen(true)}
            onNavigate={(targetPath) => navigate(targetPath)}
          />
        )}

        <main
          className={`flex-1 flex flex-col w-full min-w-0 pt-2.5 px-2.5 sm:pt-3 sm:px-4 lg:px-5 2xl:pt-4 2xl:px-7 ${
            user?.role === 'student' ? 'pb-[76px] md:pb-[19px]' : 'pb-[19px]'
          }`}
        >
          <Suspense
            fallback={
              <div className="flex-1 flex flex-col space-y-5 animate-pulse" aria-hidden="true">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="h-7 w-64 rounded-xl bg-muted" />
                    <div className="h-4 w-96 max-w-full rounded-lg bg-muted/70" />
                  </div>
                  <div className="h-10 w-36 rounded-xl bg-muted" />
                </div>
                <div className="h-16 w-full rounded-2xl bg-card/80 border border-border/60" />
                <div className="flex-1 min-h-[420px] w-full rounded-2xl bg-card/80 border border-border/60" />
              </div>
            }
          >
            <div key={pathname} className="vhb-stagger-root flex-1 flex flex-col w-full">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      {/* THANH ĐIỀU HƯỚNG ĐÁY CHẠM NGÓN CÁI DÀNH RIÊNG CHO SINH VIÊN TRÊN ĐIỆN THOẠI (< 768px) */}
      {user?.role === 'student' && (
        <nav
          data-vhb-mobile-dock="true"
          aria-label="Điều hướng nhanh trên điện thoại cho Sinh viên"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-card/96 backdrop-blur-md border-t border-border shadow-[0_-6px_22px_rgba(20,27,69,0.1)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-14 px-1">
            {[
              {
                key: 'home',
                label: 'Tổng quan',
                to: '/',
                active: pathname === '/',
                icon: LayoutDashboard,
              },
              {
                key: 'projects',
                label: 'Đề tài SV',
                to: '/nckh-sinh-vien',
                active: pathname === '/nckh-sinh-vien' && !String(search || '').includes('disbursements'),
                icon: GraduationCap,
              },
              {
                key: 'finance',
                label: 'Kinh phí',
                to: '/nckh-sinh-vien?type=disbursements',
                active: pathname === '/nckh-sinh-vien' && String(search || '').includes('disbursements'),
                icon: Wallet,
                badgeCount: counts.pendingDisbursementConfirmCount || 0,
              },
              {
                key: 'pubs',
                label: 'Công bố',
                to: '/cong-bo',
                active: pathname === '/cong-bo',
                icon: BookOpenText,
              },
              {
                key: 'docs',
                label: 'Thể lệ',
                to: '/van-ban',
                active: pathname === '/van-ban',
                icon: FileText,
              },
            ].map((item) => {
              const DockIcon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl my-1 transition-colors cursor-pointer ${
                    item.active
                      ? 'text-primary font-bold bg-accent-soft/80'
                      : 'text-muted-foreground font-medium hover:text-heading'
                  }`}
                >
                  <div className="relative">
                    <DockIcon className="w-4.5 h-4.5" />
                    {item.badgeCount > 0 && (
                      <span className="absolute -top-1 -right-2 min-w-3.5 h-3.5 px-0.5 rounded-full bg-amber-500 text-white text-[9px] font-extrabold flex items-center justify-center">
                        {item.badgeCount}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] leading-tight truncate max-w-full px-0.5">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <ChangePasswordModal open={changePwOpen} onClose={() => setChangePwOpen(false)} />
      <LegalComplianceModal open={legalModalOpen} onClose={() => setLegalModalOpen(false)} />
      <NotificationCenterDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notificationCenter={notificationCenter}
        recentLogs={recentLogs}
        userId={user?._id}
        onNavigate={(targetPath) => navigate(targetPath)}
      />

      <UserProfileModal
        open={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        onNavigate={(targetPath) => navigate(targetPath)}
      />

      <SessionDeviceModal
        open={sessionModalOpen}
        onClose={() => setSessionModalOpen(false)}
        onNavigateStorage={() => navigate('/he-thong?tab=storage')}
        onLogout={handleLogout}
      />

      <QuickCommandModal
        open={quickCmdOpen}
        onClose={() => setQuickCmdOpen(false)}
        user={user}
        onNavigate={(targetPath) => navigate(targetPath)}
        onOpenProfile={() => setProfileModalOpen(true)}
        onOpenChangePassword={() => setChangePwOpen(true)}
      />
    </div>
  );
}
