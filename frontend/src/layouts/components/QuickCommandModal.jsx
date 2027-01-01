import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  ArrowRight,
  Command,
  FolderKanban,
  GraduationCap,
  KeyRound,
  LayoutGrid,
  Mail,
  Moon,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Table2,
  Undo2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getNavigationGroupsForRole } from '../../config/navigation.js';
import { ROLES } from '../../config/permissions.js';
import { useListViewMode } from '../../hooks/useListViewMode.js';
import { executeUndoApi } from '../../lib/httpClient.js';
import { normalizeVietnamese } from '../../lib/vietnamese.js';
import { useUiStore } from '../../stores/ui.store.js';
import { useUndoStore } from '../../stores/undo.store.js';

/**
 * Hộp thoại Tìm nhanh Phân hệ & Thao tác (Ctrl + K / Cmd + K) — Lọc nghiêm ngặt theo quyền của vai trò đang đăng nhập.
 */
export function QuickCommandModal({
  open,
  onClose,
  user,
  onNavigate,
  onOpenProfile,
  onOpenChangePassword,
}) {
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const { themeMode, toggleThemeMode } = useUiStore();
  const { viewMode, setViewMode } = useListViewMode();
  const mutationStack = useUndoStore((s) => s.mutationStack);
  const undoLast = useUndoStore((s) => s.undoLast);

  const allEntries = useMemo(() => {
    const role = user?.role;
    if (!role) return [];

    const navGroups = getNavigationGroupsForRole(role);
    const navItems = [];
    for (const grp of navGroups) {
      for (const item of grp.items) {
        navItems.push({
          id: `nav-${item.path}`,
          category: grp.displayLabel,
          title: item.displayTitle || item.title,
          subtitle: `Chuyển tới mục ${item.displayTitle || item.title}`,
          badge: 'MỞ',
          icon: item.icon,
          keywords: `${item.displayTitle || ''} ${item.title || ''} ${grp.displayLabel || ''}`,
          action: () => onNavigate(item.path),
        });
      }
    }

    const quickActions = [
      ...(role === ROLES.ADMIN
        ? [
            {
              id: 'act-sys-emails',
              category: 'Điều hành Hệ thống (Admin Console)',
              title: 'Mở Trung tâm Email & Xem trước Mẫu thư',
              subtitle: 'Xem trước 13 mẫu Email VHB IRIS, gửi thử về Gmail, gạt thanh trượt Bật/Tắt giới hạn gửi & phát thông báo',
              badge: 'EMAIL',
              icon: Mail,
              keywords: 'email mau thu template smtp quen mat khau otp thanh truot gioi han gui mail',
              action: () => onNavigate('/he-thong?tab=emails'),
            },
            {
              id: 'act-sys-settings',
              category: 'Điều hành Hệ thống (Admin Console)',
              title: 'Mở Cấu hình Vận hành Hệ thống',
              subtitle: 'Thông báo toàn trường, chế độ bảo trì, đợt nhận hồ sơ, sao lưu 00:00 & máy chủ SMTP',
              badge: 'CẤU HÌNH',
              icon: Settings2,
              keywords: 'cau hinh he thong settings database thong bao bao tri smtp backup',
              action: () => onNavigate('/he-thong?tab=settings'),
            },
            {
              id: 'act-sys-health',
              category: 'Điều hành Hệ thống (Admin Console)',
              title: 'Mở Giám sát Sức khỏe & Tài nguyên',
              subtitle: 'Kiểm tra điểm sức khỏe, CPU/RAM, độ trễ cơ sở dữ liệu, ổ đĩa & dịch vụ nền',
              badge: 'HEALTH',
              icon: Activity,
              keywords: 'suc khoe he thong health monitor cpu ram ping mongodb',
              action: () => onNavigate('/he-thong?tab=health'),
            },
            {
              id: 'act-sys-users',
              category: 'Điều hành Hệ thống (Admin Console)',
              title: 'Mở Quản lý Tài khoản & Phân quyền',
              subtitle: 'Tạo tài khoản, cấp phát tài khoản hàng loạt, phân quyền 5 vai trò & thu hồi phiên',
              badge: 'USERS',
              icon: Users,
              keywords: 'tai khoan nguoi dung phan quyen cap hang loat users',
              action: () => onNavigate('/he-thong?tab=users'),
            },
          ]
        : []),
      ...(role !== ROLES.STUDENT
        ? [
            {
              id: 'act-m04-lecturer',
              category: 'Đề tài Nghiên cứu Khoa học',
              title: 'Mở Đề tài NCKH Giảng viên',
              subtitle: 'Hợp đồng KH&CN, thuyết minh 5 mục, vốn đối ứng, gia hạn & nghiệm thu',
              badge: 'GIẢNG VIÊN',
              icon: FolderKanban,
              keywords: 'de tai giang vien hop dong thuyet minh khcn',
              action: () => onNavigate('/de-tai'),
            },
            {
              id: 'act-m05-student',
              category: 'Đề tài Nghiên cứu Khoa học',
              title: 'Mở Đề tài NCKH & Khởi nghiệp Sinh viên',
              subtitle: 'Nhóm sinh viên theo Lớp/Ngành, GVHD, giải thưởng Euréka/Bộ/Trường & kinh phí SV',
              badge: 'SINH VIÊN',
              icon: GraduationCap,
              keywords: 'de tai sinh vien nckh sv khoi nghiep gvhd eureka',
              action: () => onNavigate('/nckh-sinh-vien'),
            },
          ]
        : []),
      {
        id: 'act-undo',
        category: 'Thao tác nhanh',
        title:
          mutationStack.length > 0
            ? `Hoàn tác: ${mutationStack[0].description}`
            : 'Hoàn tác / Quay lại màn hình trước (Ctrl + Z)',
        subtitle:
          mutationStack.length > 0
            ? `Đang có ${mutationStack.length} mốc thao tác dữ liệu có thể hoàn tác ngay`
            : 'Quay lại trang làm việc trước đó hoặc khôi phục thao tác vừa thực hiện',
        badge: 'CTRL Z',
        icon: Undo2,
        keywords: 'hoan tac quay lai back undo ctrl z khoi phuc',
        action: () =>
          undoLast({
            executeUndoRequest: executeUndoApi,
            navigate: onNavigate,
          }),
      },
      {
        id: 'act-disbursement',
        category: 'Thao tác nhanh',
        title:
          role === ROLES.STUDENT
            ? 'Mở Đơn giải ngân & Xác nhận Kinh phí SV'
            : 'Mở Đơn duyệt chi & Giải ngân Đề tài',
        subtitle:
          role === ROLES.STUDENT || role === ROLES.LECTURER
            ? 'Gửi đề nghị chi trả hoặc xác nhận đã nhận tiền 2 phía'
            : 'Duyệt đơn chi phí, xuất lệnh giải ngân & đối soát 2 phía',
        badge: 'CHI PHÍ',
        icon: Wallet,
        keywords: 'giai ngan duyet chi kinh phi tien xac nhan 2 phia',
        action: () =>
          onNavigate(
            role === ROLES.STUDENT
              ? '/nckh-sinh-vien?type=disbursements'
              : '/de-tai?cat=disbursements'
          ),
      },
      {
        id: 'act-profile',
        category: 'Thao tác nhanh',
        title: 'Mở Trang cá nhân & Lý lịch Khoa học',
        subtitle: 'Xem thông tin cá nhân, tải ảnh đại diện, tài khoản ngân hàng & xuất lý lịch khoa học',
        badge: 'HỒ SƠ',
        icon: User,
        keywords: 'trang ca nhan ho so ly lich khoa hoc cv avatar ngan hang',
        action: () => onOpenProfile?.(),
      },
      {
        id: 'act-view-mode',
        category: 'Thao tác nhanh',
        title:
          viewMode === 'card'
            ? 'Chuyển danh sách sang Dạng Bảng (Table View)'
            : 'Chuyển danh sách sang Dạng Thẻ (Card View)',
        subtitle: 'Áp dụng đồng bộ cho toàn bộ danh sách trên thiết bị này',
        badge: viewMode === 'card' ? 'BẢNG' : 'THẺ',
        icon: viewMode === 'card' ? Table2 : LayoutGrid,
        keywords: 'dang the dang bang card table che do hien thi danh sach',
        action: () => setViewMode(viewMode === 'card' ? 'table' : 'card'),
      },
      {
        id: 'act-theme',
        category: 'Thao tác nhanh',
        title:
          themeMode === 'dark'
            ? 'Chuyển sang Giao diện Sáng (Light Mode)'
            : 'Chuyển sang Giao diện Tối (Dark Mode)',
        subtitle: 'Đồng bộ màu sắc toàn hệ thống ngay lập tức',
        badge: themeMode === 'dark' ? 'SÁNG' : 'TỐI',
        icon: themeMode === 'dark' ? Sun : Moon,
        keywords: 'giao dien sang toi dark light mode mau nen',
        action: () => toggleThemeMode(),
      },
      {
        id: 'act-password',
        category: 'Thao tác nhanh',
        title: 'Đổi mật khẩu bảo mật tài khoản',
        subtitle: 'Cập nhật mật khẩu đăng nhập cá nhân an toàn',
        badge: 'BẢO MẬT',
        icon: KeyRound,
        keywords: 'doi mat khau bao mat password',
        action: () => onOpenChangePassword?.(),
      },
    ];

    return [...navItems, ...quickActions];
  }, [user?.role, themeMode, viewMode, mutationStack, undoLast, onNavigate, onOpenProfile, onOpenChangePassword, toggleThemeMode, setViewMode]);

  const filteredEntries = useMemo(() => {
    const normQ = normalizeVietnamese(query);
    if (!normQ) return allEntries;
    return allEntries.filter((entry) => {
      const haystack = normalizeVietnamese(
        `${entry.title} ${entry.subtitle} ${entry.keywords} ${entry.badge}`
      );
      return haystack.includes(normQ);
    });
  }, [allEntries, query]);

  useEffect(() => {
    if (!open) return undefined;
    setQuery('');
    setActiveIndex(0);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open || typeof document === 'undefined') return null;

  const executeEntry = (entry) => {
    if (!entry) return;
    onClose?.();
    entry.action?.();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredEntries.length > 0 ? (prev + 1) % filteredEntries.length : 0
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredEntries.length > 0
          ? (prev - 1 + filteredEntries.length) % filteredEntries.length
          : 0
      );
      return;
    }
    if (e.key === 'Enter' && filteredEntries[activeIndex]) {
      e.preventDefault();
      executeEntry(filteredEntries[activeIndex]);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tìm nhanh phân hệ và thao tác"
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
    >
      <div
        onClick={onClose}
        aria-hidden="true"
        className="vhb-backdrop-enter fixed inset-0 bg-[#080C1F]/60 backdrop-blur-[3px]"
      />

      <div className="vhb-modal-enter relative z-10 w-full max-w-xl rounded-2xl bg-card text-foreground border border-border shadow-[0_24px_64px_rgba(12,18,48,0.28)] dark:shadow-[0_28px_70px_rgba(2,5,18,0.75)] overflow-hidden">
        {/* Thanh ô nhập tìm kiếm tức thì */}
        <div className="px-4 py-3 border-b border-border flex items-center gap-3 bg-surface-subtle/60">
          <Search className="w-4.5 h-4.5 text-primary shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Gõ tên chức năng cần mở (VD: giải ngân, đề tài, công bố, giờ nckh...)"
            className="flex-1 bg-transparent text-sm font-medium text-heading placeholder:text-muted-foreground focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa"
              className="p-1 rounded-lg text-muted-foreground hover:text-heading hover:bg-muted transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1 rounded-lg border border-border bg-card text-[10.5px] font-mono font-bold text-muted-foreground hover:text-heading"
          >
            ESC
          </button>
        </div>

        {/* Danh sách kết quả điều hướng thông minh */}
        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground space-y-1">
              <Sparkles className="w-5 h-5 text-primary/60 mx-auto mb-1.5" />
              <p className="font-semibold text-heading">
                Không tìm thấy phân hệ hoặc thao tác khớp với &ldquo;{query}&rdquo;
              </p>
              <p>Chỉ hiển thị các chức năng thuộc quyền tài khoản hiện tại của bạn.</p>
            </div>
          ) : (
            filteredEntries.map((entry, idx) => {
              const EntryIcon = entry.icon || Command;
              const selected = idx === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => executeEntry(entry)}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-accent-soft text-heading ring-1 ring-primary/30'
                      : 'hover:bg-muted/70 text-foreground'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                        selected
                          ? 'bg-primary text-white border-primary shadow-xs'
                          : 'bg-surface-subtle text-primary border-border'
                      }`}
                    >
                      <EntryIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold text-heading truncate">
                          {entry.title}
                        </span>
                        <span className="text-[10px] font-semibold text-muted-foreground hidden sm:inline">
                          · {entry.category}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground truncate mt-0.5">
                        {entry.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-1.5 py-0.5 rounded-md bg-surface-subtle border border-border font-mono text-[10px] font-bold text-primary">
                      {entry.badge}
                    </span>
                    <ArrowRight
                      className={`w-3.5 h-3.5 transition-transform ${
                        selected ? 'text-primary translate-x-0.5' : 'text-muted-foreground/50'
                      }`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Chân hướng dẫn phím tắt */}
        <div className="px-4 py-2 bg-surface-subtle border-t border-border flex items-center justify-between text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-card border border-border font-mono text-[10px]">
                ↑↓
              </kbd>{' '}
              Di chuyển
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-card border border-border font-mono text-[10px]">
                Enter
              </kbd>{' '}
              Mở ngay
            </span>
          </div>
          <span className="font-medium text-primary">
            {filteredEntries.length} chức năng khả dụng
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
}
