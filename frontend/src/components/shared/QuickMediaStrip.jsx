import { useState } from 'react';
import {
  Cloud,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Music,
  Paperclip,
  Play,
} from 'lucide-react';
import { parseCloudLinkInfo } from '../../lib/cloudLinks.js';
import { formatFileSize } from '../../lib/formatters.js';
import { MediaPreviewModal } from './MediaPreviewModal.jsx';

const EVIDENCE_TYPE_LABELS = {
  thuyet_minh: 'Thuyết minh',
  de_cuong: 'Đề cương',
  quyet_dinh: 'Quyết định',
  bai_bao: 'Bài báo',
  bang_cap: 'Văn bằng',
  hop_dong: 'Hợp đồng',
  khac: 'Đa phương tiện',
};

function resolveKindStyle(att) {
  const kind = att?.mediaKind || 'document';
  if (kind === 'video') {
    return {
      icon: Play,
      shortLabel: 'Video',
      pillClass:
        'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100/80 dark:bg-rose-500/16 dark:text-rose-200 dark:border-rose-400/30',
      tileAccent: 'bg-rose-500/12 text-rose-600 dark:text-rose-300',
    };
  }
  if (kind === 'image') {
    return {
      icon: ImageIcon,
      shortLabel: 'Hình ảnh',
      pillClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/80 dark:bg-emerald-500/16 dark:text-emerald-200 dark:border-emerald-400/30',
      tileAccent: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300',
    };
  }
  if (kind === 'audio') {
    return {
      icon: Music,
      shortLabel: 'Audio',
      pillClass:
        'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100/80 dark:bg-violet-500/16 dark:text-violet-200 dark:border-violet-400/30',
      tileAccent: 'bg-violet-500/12 text-violet-600 dark:text-violet-300',
    };
  }
  if (kind === 'pdf') {
    return {
      icon: FileText,
      shortLabel: 'PDF',
      pillClass:
        'bg-accent-soft text-primary border-primary/25 hover:bg-primary/15',
      tileAccent: 'bg-primary/12 text-primary',
    };
  }
  if (att?.storageType === 'link') {
    return {
      icon: Cloud,
      shortLabel: 'Cloud',
      pillClass:
        'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100/80 dark:bg-sky-500/16 dark:text-sky-200 dark:border-sky-400/30',
      tileAccent: 'bg-sky-500/12 text-sky-600 dark:text-sky-300',
    };
  }
  return {
    icon: FileText,
    shortLabel: 'Tư liệu',
    pillClass:
      'bg-surface-subtle text-foreground border-border hover:bg-muted',
    tileAccent: 'bg-muted text-primary',
  };
}

function buildPreviewPayload(att) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
  const typeLabel = EVIDENCE_TYPE_LABELS[att?.evidenceType] || 'Tư liệu đính kèm';

  if (att?.storageType === 'link' && att?.externalUrl) {
    const info = parseCloudLinkInfo(att.externalUrl);
    return {
      title: att.originalName,
      fileName: att.originalName,
      url: info.url,
      externalUrl: info.url,
      embedUrl: info.embedUrl,
      kind: info.embedKind,
      isCloudLink: true,
      providerLabel: info.providerLabel,
      subtitle: `${typeLabel} · Lưu trữ trên ${info.providerLabel}`,
    };
  }

  const downloadUrl = `${apiBase}/attachments/${att._id}/download`;
  const inlineUrl = `${downloadUrl}?inline=1`;

  return {
    title: att.originalName,
    fileName: att.originalName,
    url: inlineUrl,
    downloadUrl,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    subtitle: `${typeLabel} · ${formatFileSize(att.sizeBytes)}`,
  };
}

/**
 * Thanh Xem nhanh Đa phương tiện 1 chạm (Quick Media Preview Strip):
 * - variant="inline": Hiển thị các nút chip gọn ngay trên dòng Bảng / Thẻ Card để mở xem trực tiếp Video/Ảnh/PDF/Drive chỉ với 1 nhấp chuột.
 * - variant="showcase": Khung thẻ trực quan ở đầu Drawer Chi tiết đề tài kèm nút mở Tab Minh chứng đầy đủ.
 */
export function QuickMediaStrip({
  mediaSummary,
  variant = 'inline',
  maxInline = 2,
  onOpenAllEvidence,
}) {
  const [previewMedia, setPreviewMedia] = useState(null);

  const totalCount = Number(mediaSummary?.totalCount) || 0;
  const items = Array.isArray(mediaSummary?.items) ? mediaSummary.items : [];

  if (totalCount === 0 || items.length === 0) {
    return null;
  }

  const handleOpenItem = (e, att) => {
    e?.stopPropagation();
    setPreviewMedia(buildPreviewPayload(att));
  };

  if (variant === 'showcase') {
    return (
      <>
        <div className="p-3.5 rounded-2xl border border-primary/20 bg-gradient-to-r from-accent-soft/65 via-card to-card space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5" />
              <span>Tư liệu &amp; Đa phương tiện xem nhanh ({totalCount})</span>
            </span>
            {onOpenAllEvidence && (
              <button
                type="button"
                onClick={onOpenAllEvidence}
                className="text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Paperclip className="w-3 h-3" />
                <span>Quản lý &amp; Tải thêm tư liệu →</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.slice(0, 4).map((att) => {
              const style = resolveKindStyle(att);
              const Icon = style.icon;
              const typeLabel = EVIDENCE_TYPE_LABELS[att.evidenceType] || style.shortLabel;
              return (
                <button
                  key={att._id}
                  type="button"
                  onClick={(e) => handleOpenItem(e, att)}
                  className="group p-2.5 rounded-xl bg-card border border-border hover:border-primary/45 hover:shadow-xs flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style.tileAccent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-heading truncate group-hover:text-primary transition-colors">
                        {att.originalName}
                      </p>
                      <p className="text-[10.5px] text-muted-foreground truncate">
                        {typeLabel} · {att.storageType === 'link' ? 'Đám mây / Trực tuyến' : formatFileSize(att.sizeBytes)}
                      </p>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        <MediaPreviewModal
          open={Boolean(previewMedia)}
          onClose={() => setPreviewMedia(null)}
          media={previewMedia}
        />
      </>
    );
  }

  const visibleItems = items.slice(0, maxInline);
  const remainingCount = Math.max(0, totalCount - visibleItems.length);

  return (
    <>
      <div
        className="flex flex-wrap items-center gap-1.5 pt-1"
        onClick={(e) => e.stopPropagation()}
      >
        {visibleItems.map((att) => {
          const style = resolveKindStyle(att);
          const Icon = style.icon;
          return (
            <button
              key={att._id}
              type="button"
              onClick={(e) => handleOpenItem(e, att)}
              title={`Bấm để xem trực tiếp: ${att.originalName}`}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer max-w-[195px] ${style.pillClass}`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{att.originalName}</span>
            </button>
          );
        })}

        {remainingCount > 0 && (
          <button
            type="button"
            onClick={(e) => {
              if (onOpenAllEvidence) {
                e.stopPropagation();
                onOpenAllEvidence();
              } else {
                handleOpenItem(e, items[maxInline] || items[0]);
              }
            }}
            title={`Còn ${remainingCount} tệp / liên kết đa phương tiện khác`}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border border-border bg-surface-subtle hover:bg-muted text-[10px] font-bold text-muted-foreground hover:text-heading transition-colors cursor-pointer"
          >
            <Paperclip className="w-2.5 h-2.5" />
            <span>+{remainingCount}</span>
          </button>
        )}
      </div>

      <MediaPreviewModal
        open={Boolean(previewMedia)}
        onClose={() => setPreviewMedia(null)}
        media={previewMedia}
      />
    </>
  );
}
