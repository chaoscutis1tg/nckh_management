import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  KeyRound,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Settings2,
  Sparkles,
  Sun,
  User,
} from 'lucide-react';
import {
  ROLE_LABELS,
  getPrimaryRecordsPathForRole,
} from '../../config/permissions.js';
import { useUiStore } from '../../stores/ui.store.js';
import { getUserInitials, resolveProfileBannerStyle } from '../lib/profileBanners.js';

function getCurrentShiftInfo(now = new Date()) {
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const h = now.getHours();
  let shift = 'Ca Tối';
  if (h >= 5 && h < 12) shift = 'Ca Sáng';
  else if (h >= 12 && h < 18) shift = 'Ca Chiều';
  return { timeText: `${hh}:${mm}`, shiftText: shift };
}

/**
 * Nút Hồ sơ Người dùng trên Header & Popover Dropdown đồng bộ 2 chế độ Sáng / Tối.
 */
export function UserProfileMenu({
  user,
  stats = { totalOutputs: 0, deadlineCount: 0, notifCount: 0 },
  onOpenProfile,
  onOpenChangePassword,
  onOpenSession,
  onOpenNotifications,
  onNavigate,
  onLogout,
}) {
  const [open, setOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const [clock, setClock] = useState(() => getCurrentShiftInfo());
  const containerRef = useRef(null);

  const { themeMode, setThemeMode } = useUiStore();

  useEffect(() => {
    const timer = setInterval(() => {
      setClock(getCurrentShiftInfo());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (!user) return null;

  const initials = getUserInitials(user.fullName);
  const roleText = ROLE_LABELS[user.role] || user.role;
  const subIdentity = user.unit?.name || 'Phòng QLKH&XB · VHB';
  const validAvatar = Boolean(user.avatarUrl) && failedAvatarUrl !== user.avatarUrl;
  const bannerStyle = resolveProfileBannerStyle(user.bannerPreset, user.bannerCustomColor);

  return (
    <div ref={containerRef} className="relative">
      {/* Trigger Pill trên Header — đồng bộ Sáng / Tối & hiển thị Avatar thật */}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`group flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-2xl border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
          open
            ? 'bg-accent-soft border-primary/50 shadow-xs'
            : 'bg-surface-subtle hover:bg-accent-soft/80 border-border hover:border-primary/40'
        }`}
      >
        <div className="relative w-8.5 h-8.5 rounded-full bg-gradient-to-br from-[#4358C7] via-[#2F429E] to-[#161F52] text-white font-bold text-xs flex items-center justify-center shadow-xs ring-2 ring-primary/20 shrink-0">
          {validAvatar ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName}
              onError={() => setFailedAvatarUrl(user.avatarUrl)}
              className="w-full h-full rounded-full object-cover"
            />
          ) : (
            <span>{initials}</span>
          )}
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-card"
          />
        </div>

        <div className="hidden sm:block text-left min-w-0 max-w-[168px]">
          <p className="text-xs font-bold text-heading truncate leading-tight">
            {user.fullName}
          </p>
          <p className="text-[10px] font-bold uppercase tracking-wider text-primary truncate mt-0.5">
            {roleText}
          </p>
        </div>

        <ChevronDown
          className={`w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-transform duration-200 shrink-0 ${
            open ? 'rotate-180 text-primary' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Executive Profile Popover Dropdown — đồng bộ hoàn toàn 2 chế độ Sáng & Tối */}
      {open && (
        <div
          role="menu"
          className="vhb-modal-enter absolute right-0 mt-2.5 w-[min(352px,calc(100vw-24px))] rounded-2xl bg-card text-foreground border border-border shadow-[0_22px_54px_rgba(20,27,69,0.16)] dark:bg-[#0F152F] dark:text-slate-100 dark:border-[#29366E] dark:shadow-[0_24px_60px_rgba(4,7,22,0.65)] overflow-hidden z-50 select-none"
        >
          {/* Dải màu bìa mini đồng bộ với Banner Discord của người dùng */}
          <div style={bannerStyle} className="h-14 w-full relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-10 w-28 h-28 rounded-full border-[12px] border-white/10"
            />
          </div>

          {/* Khối Đầu: Chỉ riêng vòng tròn Avatar đè viền Banner; Tên & Huy hiệu nằm gọn hoàn toàn trên nền Card */}
          <div className="px-4 pb-3.5 pt-2.5 border-b border-border dark:border-white/10 relative">
            <div className="flex items-start justify-between gap-2">
              <div className="relative -mt-10 w-14 h-14 rounded-full bg-gradient-to-br from-[#3C50BE] to-[#1D2A6E] ring-4 ring-card dark:ring-[#0F152F] text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-md">
                {validAvatar ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName}
                    onError={() => setFailedAvatarUrl(user.avatarUrl)}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 dark:bg-emerald-400 ring-2 ring-card dark:ring-[#0F152F]" />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-primary/10 border border-primary/25 text-[10px] font-bold uppercase tracking-wide text-primary dark:bg-[#394EC4]/45 dark:border-indigo-400/35 dark:text-indigo-100">
                  <Sparkles className="w-3 h-3 text-primary dark:text-indigo-300" />
                  <span>{roleText}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-emerald-500/12 border border-emerald-500/25 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-400/25 dark:text-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                  <span>
                    {clock.timeText} • {clock.shiftText}
                  </span>
                </span>
              </div>
            </div>

            <div className="mt-2 min-w-0">
              <p className="text-[15px] font-extrabold text-heading dark:text-white truncate leading-snug">
                {user.fullName}
              </p>
              <p className="text-[11.5px] text-muted-foreground dark:text-indigo-200/80 truncate mt-0.5">
                @{user.username} • {subIdentity}
              </p>
            </div>

            {/* 3 Chỉ số Tương tác Nhanh */}
            <div className="grid grid-cols-3 gap-2 mt-3.5">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onNavigate(getPrimaryRecordsPathForRole(user.role));
                }}
                className="rounded-xl bg-white/90 hover:bg-white border border-border/90 dark:bg-[#0B1024]/65 dark:hover:bg-[#0B1024] dark:border-white/10 px-2 py-2 text-center transition-colors cursor-pointer shadow-2xs dark:shadow-none"
              >
                <p className="text-sm font-extrabold text-heading dark:text-white tabular-nums">
                  {stats.totalOutputs}
                </p>
                <p className="text-[10.5px] text-muted-foreground dark:text-indigo-200/75 mt-0.5">
                  Hồ sơ KHCN
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenNotifications();
                }}
                className="rounded-xl bg-white/90 hover:bg-white border border-border/90 dark:bg-[#0B1024]/65 dark:hover:bg-[#0B1024] dark:border-white/10 px-2 py-2 text-center transition-colors cursor-pointer shadow-2xs dark:shadow-none"
              >
                <p className="text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {stats.deadlineCount}
                </p>
                <p className="text-[10.5px] text-muted-foreground dark:text-indigo-200/75 mt-0.5">
                  Sắp / Quá hạn
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenNotifications();
                }}
                className="rounded-xl bg-white/90 hover:bg-white border border-border/90 dark:bg-[#0B1024]/65 dark:hover:bg-[#0B1024] dark:border-white/10 px-2 py-2 text-center transition-colors cursor-pointer shadow-2xs dark:shadow-none"
              >
                <p className="text-sm font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                  {stats.notifCount}
                </p>
                <p className="text-[10.5px] text-muted-foreground dark:text-indigo-200/75 mt-0.5">
                  Thông báo
                </p>
              </button>
            </div>
          </div>

          {/* Danh sách Tiện ích Cá nhân (Gọn sạch: Trang cá nhân, Đổi mật khẩu, Phiên & Thiết bị + Không gian Điều hành cho Admin) */}
          <div className="p-2 space-y-0.5">
            {user.role === 'admin' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onNavigate('/he-thong?tab=health');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-amber-500/10 dark:hover:bg-amber-400/12 flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-700 border border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/25 flex items-center justify-center shrink-0">
                    <Settings2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-heading dark:text-white">
                      Điều hành &amp; Cài đặt Hệ thống
                    </p>
                    <p className="text-[11px] text-muted-foreground dark:text-slate-400 truncate">
                      Mở Không gian Vận hành riêng (Sức khỏe, Cấu hình, Sao lưu)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onNavigate('/he-thong?tab=emails');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-indigo-500/10 dark:hover:bg-indigo-400/12 flex items-center gap-3 text-left transition-colors cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-700 border border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-heading dark:text-white">
                      Trung tâm Email &amp; Xem trước Mẫu thư
                    </p>
                    <p className="text-[11px] text-muted-foreground dark:text-slate-400 truncate">
                      Xem 13 mẫu Email VHB IRIS &amp; thanh trượt giới hạn gửi
                    </p>
                  </div>
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfile();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-muted/80 dark:hover:bg-white/[0.06] flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-700 border border-sky-500/20 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-400/20 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-heading dark:text-white">
                  Trang cá nhân &amp; Lý lịch KH
                </p>
                <p className="text-[11px] text-muted-foreground dark:text-slate-400 truncate">
                  Hồ sơ cá nhân, công trình NCKH &amp; giải ngân
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenChangePassword();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-muted/80 dark:hover:bg-white/[0.06] flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-violet-500/12 text-violet-700 border border-violet-500/20 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-400/20 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-heading dark:text-white">
                  Đổi mật khẩu bảo mật
                </p>
                <p className="text-[11px] text-muted-foreground dark:text-slate-400 truncate">
                  Cập nhật mật khẩu đăng nhập cá nhân
                </p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenSession();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-muted/80 dark:hover:bg-white/[0.06] flex items-center gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-indigo-500/12 text-primary border border-primary/20 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/20 flex items-center justify-center shrink-0">
                <Monitor className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-heading dark:text-white">
                  Phiên &amp; Thiết bị
                </p>
                <p className="text-[11px] text-muted-foreground dark:text-slate-400 truncate">
                  {user.role === 'admin'
                    ? 'Kiểm tra phiên đăng nhập & lịch sao lưu 00:00'
                    : 'Kiểm tra phiên đăng nhập & bảo mật thiết bị'}
                </p>
              </div>
            </button>
          </div>

          {/* Bộ chuyển 2 Chế độ Giao diện đồng bộ: Sáng | Tối */}
          <div className="mx-2.5 mb-2.5 p-2.5 rounded-xl bg-surface-subtle border border-border dark:bg-white/[0.04] dark:border-white/10">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2 text-xs font-bold text-heading dark:text-white">
                {themeMode === 'dark' ? (
                  <Moon className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>Chế độ giao diện</span>
              </div>
              <span className="text-[10.5px] font-semibold text-muted-foreground">
                {themeMode === 'dark' ? 'Giao diện Tối' : 'Giao diện Sáng'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mt-2 p-1 rounded-xl bg-muted/90 dark:bg-[#090D1F]">
              <button
                type="button"
                onClick={() => setThemeMode('light')}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  themeMode !== 'dark'
                    ? 'bg-white text-[#141B45] shadow-xs border border-border/70'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Sáng</span>
              </button>

              <button
                type="button"
                onClick={() => setThemeMode('dark')}
                className={`py-1.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  themeMode === 'dark'
                    ? 'bg-[#4F63E7] text-white shadow-[0_2px_10px_rgba(79,99,231,0.45)]'
                    : 'text-slate-600 hover:text-[#141B45]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Tối</span>
              </button>
            </div>
          </div>

          {/* Chân Dropdown: Đăng xuất */}
          <div className="p-2 border-t border-border bg-surface-subtle/70 dark:border-white/10 dark:bg-[#0B1024]/70">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-rose-500/10 dark:hover:bg-rose-500/12 flex items-center gap-3 text-left transition-colors cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-xl bg-rose-500/12 text-rose-600 border border-rose-500/20 dark:bg-rose-500/15 dark:text-rose-400 dark:border-rose-400/20 flex items-center justify-center shrink-0 group-hover:bg-rose-500/20">
                <LogOut className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-rose-600 dark:text-rose-400">Đăng xuất</p>
                <p className="text-[11px] text-rose-600/75 dark:text-rose-300/70 truncate">
                  Thoát khỏi tài khoản hiện tại
                </p>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
