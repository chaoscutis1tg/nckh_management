import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Clock,
  FileCheck2,
  History,
  Megaphone,
  Wallet,
  X,
} from 'lucide-react';
import { Badge, Button, Drawer } from '../../components/index.js';
import { systemOverviewApi } from '../../features/dashboard/api/system.api.js';
import { formatDateTimeVN } from '../../lib/formatters.js';
import { toast } from '../../stores/toast.store.js';

const CATEGORY_META = {
  disbursement: {
    label: 'Giải ngân 2 phía',
    icon: Wallet,
    accent: 'bg-indigo-500/12 text-primary',
  },
  proposal: {
    label: 'Xét duyệt Đề xuất',
    icon: FileCheck2,
    accent: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  },
  deadline: {
    label: 'Tiến độ & Hạn NT',
    icon: Clock,
    accent: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
};

const SEVERITY_BADGE = {
  critical: 'danger',
  action: 'warning',
  warning: 'warning',
  info: 'indigo',
};

/**
 * 1. Nút Chuông Thông báo Trực quan trên Header (Có vòng sóng phát sáng & nhãn số lượng cần xử lý để không bao giờ bị bỏ lỡ).
 */
export function HeaderNotificationBell({ notificationCenter, recentLogsCount = 0, onClick }) {
  const unreadCount = notificationCenter?.unreadCount ?? 0;
  const unreadUrgentCount = notificationCenter?.unreadUrgentCount ?? 0;
  const criticalCount = notificationCenter?.criticalCount ?? 0;
  const hasAnnouncement =
    Boolean(notificationCenter?.announcement) &&
    !notificationCenter.announcement.isDismissed;

  const badgeNumber = unreadCount + (hasAnnouncement ? 1 : 0);
  const isCritical = criticalCount > 0;
  const isUrgent = unreadUrgentCount > 0 || hasAnnouncement;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Trung tâm thông báo (${badgeNumber} mục chưa đọc)`}
      title="Mở Trung tâm Thông báo & Cảnh báo cần xử lý"
      className={`relative h-9 sm:h-10 px-2.5 sm:px-3 rounded-2xl border flex items-center justify-center gap-1.5 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-primary ${
        isCritical && unreadCount > 0
          ? 'border-rose-300 bg-rose-50/90 hover:bg-rose-100/80 text-rose-700 dark:border-rose-400/40 dark:bg-rose-500/16 dark:text-rose-200'
          : isUrgent
            ? 'border-amber-300 bg-amber-50/90 hover:bg-amber-100/80 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/16 dark:text-amber-200'
            : 'border-border bg-surface-subtle hover:bg-accent-soft text-muted-foreground hover:text-primary'
      }`}
    >
      <div className="relative flex items-center justify-center">
        {isUrgent && badgeNumber > 0 ? (
          <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Bell className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        {isUrgent && badgeNumber > 0 && (
          <span
            aria-hidden="true"
            className={`absolute -inset-1 rounded-full opacity-45 animate-ping ${
              isCritical ? 'bg-rose-500' : 'bg-amber-500'
            }`}
          />
        )}
      </div>

      {badgeNumber > 0 ? (
        <>
          <span className="hidden lg:inline text-xs font-bold whitespace-nowrap">
            {isCritical ? 'Khẩn cấp' : isUrgent ? 'Cần xử lý' : 'Thông báo'}
          </span>
          <span
            className={`min-w-5 h-5 px-1.5 rounded-full text-[10.5px] font-extrabold text-white flex items-center justify-center tabular-nums shadow-2xs ${
              isCritical ? 'bg-rose-600' : isUrgent ? 'bg-amber-600' : 'bg-primary'
            }`}
          >
            {badgeNumber}
          </span>
        </>
      ) : (
        recentLogsCount > 0 && (
          <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
        )
      )}
    </button>
  );
}

/**
 * 2. Dải Thông báo Ghim Toàn Trường & Cảnh báo Nhắc việc Cấp bách ngay đầu trang (Chống bỏ sót 100%).
 */
export function WorkspaceAlertStrip({
  notificationCenter,
  userId,
  onOpenCenter,
  onNavigate,
}) {
  const queryClient = useQueryClient();
  const [dismissing, setDismissing] = useState(false);

  const items = notificationCenter?.items || [];
  const announcement = notificationCenter?.announcement || null;
  const showAnnouncement = Boolean(announcement && !announcement.isDismissed);

  const unreadDisburseActions = items.filter(
    (i) => !i.isRead && i.category === 'disbursement' && i.needsAction
  );
  const unreadProposalActions = items.filter(
    (i) => !i.isRead && i.category === 'proposal' && (i.needsAction || i.severity === 'critical')
  );
  const unreadOverdueItems = items.filter(
    (i) => !i.isRead && i.category === 'deadline' && i.severity === 'critical'
  );

  const hasUrgentChips =
    unreadDisburseActions.length > 0 ||
    unreadProposalActions.length > 0 ||
    unreadOverdueItems.length > 0;

  if (!showAnnouncement && !hasUrgentChips) {
    return null;
  }

  const handleDismissAnnouncement = async () => {
    if (!announcement?.key) return;
    setDismissing(true);
    try {
      await systemOverviewApi.markNotificationsRead({
        keys: [],
        dismissAnnouncementKey: announcement.key,
      });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard', userId || 'anon'] });
    } catch {
      // ignore
    } finally {
      setDismissing(false);
    }
  };

  const annStyle =
    announcement?.variant === 'urgent'
      ? 'bg-rose-50/90 border-rose-200 text-rose-900 dark:bg-rose-500/14 dark:border-rose-400/35 dark:text-rose-100'
      : announcement?.variant === 'warning'
        ? 'bg-amber-50/90 border-amber-200 text-amber-950 dark:bg-amber-500/14 dark:border-amber-400/35 dark:text-amber-100'
        : 'bg-accent-soft/85 border-primary/25 text-heading';

  return (
    <div className="px-2.5 sm:px-4 lg:px-5 2xl:px-7 pt-2 space-y-1.5 shrink-0">
      {showAnnouncement && (
        <div
          role="region"
          aria-label="Thông báo toàn trường"
          className={`rounded-xl border px-3 py-1.5 flex items-center justify-between gap-2.5 text-xs ${annStyle}`}
        >
          <button
            type="button"
            onClick={onOpenCenter}
            title={`${announcement.title}: ${announcement.message} (Bấm để xem đầy đủ)`}
            className="flex items-center gap-2 min-w-0 text-left flex-1 cursor-pointer"
          >
            <Megaphone className="w-3.5 h-3.5 text-primary shrink-0" />
            <p className="min-w-0 truncate">
              <strong className="mr-1.5">{announcement.title}:</strong>
              <span className="opacity-90">{announcement.message}</span>
            </p>
          </button>
          <button
            type="button"
            disabled={dismissing}
            onClick={handleDismissAnnouncement}
            title="Ẩn thông báo đã đọc này"
            className="px-2 py-0.5 rounded-lg bg-card/85 hover:bg-card border border-border text-[11px] font-semibold text-heading shrink-0 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Đã đọc</span>
          </button>
        </div>
      )}

      {hasUrgentChips && (
        <div className="rounded-xl border border-amber-300/80 dark:border-amber-400/30 bg-gradient-to-r from-amber-50/90 via-card to-card dark:from-amber-500/12 dark:via-card dark:to-card px-3 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-900 dark:text-amber-200 mr-1">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>Nhắc việc quan trọng chưa xử lý:</span>
            </span>

            {unreadOverdueItems.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate(unreadOverdueItems[0].path)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 transition-colors cursor-pointer"
              >
                <span>{unreadOverdueItems.length} hồ sơ quá hạn nghiệm thu</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}

            {unreadDisburseActions.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate(unreadDisburseActions[0].path)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-white text-[11px] font-bold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <span>{unreadDisburseActions.length} đợt kinh phí cần đối soát / xác nhận</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}

            {unreadProposalActions.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate(unreadProposalActions[0].path)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-600 text-white text-[11px] font-bold hover:bg-violet-700 transition-colors cursor-pointer"
              >
                <span>{unreadProposalActions.length} thuyết minh đề xuất chờ xử lý</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCenter}
            className="text-[11.5px] font-bold text-primary hover:underline shrink-0 cursor-pointer ml-auto"
          >
            Mở Trung tâm Thông báo →
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * 3. Ngăn Trung tâm Thông báo & Cảnh báo Toàn diện (Lưu vết Đã đọc / Chưa đọc, lọc theo nhóm, điều hướng 1 chạm).
 */
export function NotificationCenterDrawer({
  open,
  onClose,
  notificationCenter,
  recentLogs = [],
  userId,
  onNavigate,
}) {
  const queryClient = useQueryClient();
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'unread' | 'disbursement' | 'proposal' | 'deadline' | 'activity'
  const [busyKey, setBusyKey] = useState('');

  const items = notificationCenter?.items || [];
  const announcement = notificationCenter?.announcement || null;
  const unreadCount = items.filter((i) => !i.isRead).length;
  const warningDays = notificationCenter?.deadlineWarningDays ?? 30;

  const filteredItems = items.filter((it) => {
    if (filterTab === 'unread') return !it.isRead;
    if (filterTab === 'disbursement') return it.category === 'disbursement';
    if (filterTab === 'proposal') return it.category === 'proposal';
    if (filterTab === 'deadline') return it.category === 'deadline';
    return true;
  });

  const handleMarkKeys = async (keys = [], markUnreadKeys = []) => {
    try {
      setBusyKey(keys[0] || markUnreadKeys[0] || 'all');
      await systemOverviewApi.markNotificationsRead({ keys, markUnreadKeys });
      await queryClient.invalidateQueries({
        queryKey: ['system', 'dashboard', userId || 'anon'],
      });
    } catch (err) {
      toast.error(err.message || 'Không thể cập nhật trạng thái thông báo.');
    } finally {
      setBusyKey('');
    }
  };

  const handleMarkAllRead = async () => {
    const unreadKeys = items.filter((i) => !i.isRead).map((i) => i.alertKey);
    if (unreadKeys.length === 0) return;
    await handleMarkKeys(unreadKeys, []);
    toast.success(`Đã đánh dấu đã đọc toàn bộ ${unreadKeys.length} thông báo.`);
  };

  const handleOpenNotificationAction = (item) => {
    if (!item.isRead) {
      systemOverviewApi
        .markNotificationsRead({ keys: [item.alertKey] })
        .then(() =>
          queryClient.invalidateQueries({
            queryKey: ['system', 'dashboard', userId || 'anon'],
          })
        )
        .catch(() => {});
    }
    onClose?.();
    if (item.path) {
      onNavigate?.(item.path);
    }
  };

  const filterTabs = [
    { key: 'all', label: `Tất cả (${items.length})` },
    { key: 'unread', label: `Chưa đọc (${unreadCount})` },
    {
      key: 'disbursement',
      label: `Giải ngân (${items.filter((i) => i.category === 'disbursement').length})`,
    },
    {
      key: 'proposal',
      label: `Đề xuất (${items.filter((i) => i.category === 'proposal').length})`,
    },
    {
      key: 'deadline',
      label: `Hạn nghiệm thu (${items.filter((i) => i.category === 'deadline').length})`,
    },
    { key: 'activity', label: `Nhật ký (${recentLogs.length})` },
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="lg"
      title="Trung tâm Thông báo & Cảnh báo Hành động"
      subtitle={`Theo dõi đối soát giải ngân 2 phía, xét duyệt đề xuất 3 cấp và cảnh báo hạn nghiệm thu sớm ${warningDays} ngày.`}
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={CheckCheck}
            disabled={unreadCount === 0 || busyKey === 'all'}
            onClick={handleMarkAllRead}
          >
            Đánh dấu đã đọc tất cả ({unreadCount})
          </Button>
          <Button variant="outline" size="sm" onClick={onClose}>
            Đóng
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Thông báo ghim chính thức từ Nhà trường (nếu có) */}
        {announcement && (
          <div className="p-3.5 rounded-2xl border border-primary/30 bg-accent-soft/75 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-primary inline-flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5" />
                <span>{announcement.title}</span>
              </span>
              <Badge variant="indigo">Thông báo Ghim</Badge>
            </div>
            <p className="text-foreground leading-relaxed">{announcement.message}</p>
          </div>
        )}

        {/* Bộ lọc phân nhóm thông báo */}
        <div role="tablist" className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5">
          {filterTabs.map((t) => {
            const active = filterTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilterTab(t.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary text-white border-primary shadow-2xs'
                    : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {filterTab === 'activity' ? (
          <div className="space-y-2">
            {recentLogs.length === 0 ? (
              <p className="py-10 text-center text-muted-foreground">
                Chưa có bản ghi nhật ký hoạt động gần đây.
              </p>
            ) : (
              recentLogs.map((log) => (
                <div
                  key={log._id}
                  className="p-3 rounded-xl border border-border bg-card flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-xl bg-accent-soft text-primary flex items-center justify-center shrink-0 mt-0.5">
                    <History className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-heading">{log.actorFullName}</span>
                      <span className="font-mono text-[10.5px] text-muted-foreground">
                        {formatDateTimeVN(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-foreground leading-relaxed">{log.summary}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center space-y-2 rounded-2xl border border-dashed border-border bg-surface-subtle">
            <Bell className="w-7 h-7 text-primary/50 mx-auto" />
            <p className="text-sm font-bold text-heading">
              {filterTab === 'unread'
                ? 'Tuyệt vời! Bạn đã đọc hết toàn bộ thông báo và cảnh báo.'
                : 'Không có cảnh báo nào trong danh mục này.'}
            </p>
            <p className="text-xs text-muted-foreground">
              Hệ thống vẫn liên tục giám sát hạn nghiệm thu, giải ngân 2 phía và đề xuất mới theo thời gian thực.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredItems.map((item) => {
              const catMeta = CATEGORY_META[item.category] || CATEGORY_META.deadline;
              const CatIcon = catMeta.icon;
              const isCritical = item.severity === 'critical';

              return (
                <div
                  key={item.alertKey}
                  className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                    !item.isRead
                      ? isCritical
                        ? 'bg-rose-50/60 border-rose-300 dark:bg-rose-500/10 dark:border-rose-400/40 shadow-2xs'
                        : 'bg-card border-primary/35 shadow-2xs'
                      : 'bg-surface-subtle/65 border-border/80 opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${catMeta.accent}`}
                      >
                        <CatIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!item.isRead && (
                            <span
                              title="Chưa đọc"
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isCritical ? 'bg-rose-600' : 'bg-primary'
                              }`}
                            />
                          )}
                          <span className="font-mono font-bold text-primary">{item.code}</span>
                          <span className="text-[11px] text-muted-foreground">
                            · {catMeta.label}
                          </span>
                        </div>
                        <p className="text-[13px] font-bold text-heading leading-snug">
                          {item.title}
                        </p>
                      </div>
                    </div>

                    <Badge
                      variant={SEVERITY_BADGE[item.severity] || 'indigo'}
                      className="shrink-0"
                    >
                      {item.badgeText}
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed pl-10.5">
                    {item.subtitle}
                  </p>

                  <div className="pt-1 pl-10.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={busyKey === item.alertKey}
                      onClick={() =>
                        item.isRead
                          ? handleMarkKeys([], [item.alertKey])
                          : handleMarkKeys([item.alertKey], [])
                      }
                      className="text-[11px] font-semibold text-muted-foreground hover:text-heading cursor-pointer"
                    >
                      {item.isRead ? 'Đánh dấu chưa đọc' : 'Đánh dấu đã đọc'}
                    </button>

                    <Button
                      size="sm"
                      variant={!item.isRead ? 'primary' : 'secondary'}
                      rightIcon={ArrowRight}
                      onClick={() => handleOpenNotificationAction(item)}
                    >
                      {item.actionLabel || 'Mở xử lý ngay'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}
