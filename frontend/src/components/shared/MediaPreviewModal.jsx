import { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Music,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Badge } from '../ui/Badge.jsx';
import { formatFileSize } from '../../lib/formatters.js';

function detectMediaKind(media) {
  if (!media) return 'document';
  if (media.kind) return media.kind;

  const mime = String(media.mimeType || '').toLowerCase();
  const name = String(media.fileName || media.title || media.url || '').toLowerCase();

  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/.test(name)) {
    return 'image';
  }
  if (mime.startsWith('video/') || /\.(mp4|webm|ogg)(\?|$)/.test(name)) {
    return 'video';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac)(\?|$)/.test(name)) {
    return 'audio';
  }
  if (mime === 'application/pdf' || /\.pdf(\?|$)/.test(name)) {
    return 'pdf';
  }
  return 'document';
}

const KIND_META = {
  image: { label: 'Hình ảnh', icon: ImageIcon },
  video: { label: 'Video 16:9', icon: Film },
  audio: { label: 'Âm thanh', icon: Music },
  pdf: { label: 'Tài liệu PDF', icon: FileText },
  iframe: { label: 'Xem trước Đám mây', icon: Cloud },
  external_cloud: { label: 'Lưu trữ Đám mây', icon: Cloud },
  document: { label: 'Tệp văn phòng', icon: FileSpreadsheet },
};

/**
 * Trình xem Đa phương tiện & Liên kết Đám mây co dãn đa thiết bị (Ảnh Zoom/Xoay, Video 16:9, Audio, PDF, Google Drive/Cloud).
 */
export function MediaPreviewModal({ open, onClose, media }) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [copied, setCopied] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setCopied(false);
    setFailedImageUrl(null);
    setExpanded(false);
  }, [media?.url, media?.embedUrl, open]);

  const handleClose = () => {
    setZoom(1);
    setRotation(0);
    setCopied(false);
    setFailedImageUrl(null);
    setExpanded(false);
    onClose?.();
  };

  if (!media) return null;

  const kind = detectMediaKind(media);
  const meta = KIND_META[kind] || KIND_META.document;
  const KindIcon = meta.icon;
  const externalTargetUrl = media.externalUrl || media.url;

  const handleCopyUrl = async () => {
    if (!externalTargetUrl) return;
    try {
      await navigator.clipboard.writeText(externalTargetUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      size={expanded ? 'full' : 'xl'}
      title={media.title || media.fileName || 'Xem trực tiếp minh chứng'}
      description={
        media.subtitle ||
        [
          media.providerLabel || meta.label,
          media.sizeBytes ? formatFileSize(media.sizeBytes) : null,
        ]
          .filter(Boolean)
          .join(' · ')
      }
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="indigo" className="gap-1">
              <KindIcon className="w-3.5 h-3.5" />
              {media.providerLabel || meta.label}
            </Badge>
            {kind === 'image' && (
              <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.25).toFixed(2))))}
                  aria-label="Thu nhỏ ảnh"
                  title="Thu nhỏ"
                  className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-xs font-mono font-semibold text-heading tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  aria-label="Phóng to ảnh"
                  title="Phóng to"
                  className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  aria-label="Xoay ảnh 90 độ"
                  title="Xoay 90°"
                  className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  aria-label="Đặt lại kích thước vừa khung"
                  title="Vừa khung"
                  className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-primary cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(kind === 'video' || kind === 'pdf' || kind === 'iframe' || kind === 'image') && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={expanded ? Minimize2 : Maximize2}
                onClick={() => setExpanded((v) => !v)}
                className="hidden sm:inline-flex"
              >
                {expanded ? 'Thu vừa' : 'Rộng toàn khung'}
              </Button>
            )}
            {externalTargetUrl && !media.isLocalBlob && (
              <a href={externalTargetUrl} target="_blank" rel="noopener noreferrer">
                <Button variant="outline" size="sm" leftIcon={ExternalLink}>
                  {media.isCloudLink ? `Mở trên ${media.providerLabel || 'Cloud'}` : 'Mở tab mới'}
                </Button>
              </a>
            )}
            {!media.isCloudLink && (media.downloadUrl || media.url) && (
              <a href={media.downloadUrl || media.url} download={media.fileName || true}>
                <Button variant="secondary" size="sm" leftIcon={Download}>
                  Tải về
                </Button>
              </a>
            )}
            <Button variant="primary" size="sm" onClick={handleClose}>
              Đóng
            </Button>
          </div>
        </div>
      }
    >
      {kind === 'image' && (
        <div
          className={`w-full min-h-[220px] sm:min-h-[320px] ${
            expanded ? 'max-h-[76dvh]' : 'max-h-[62dvh]'
          } overflow-auto rounded-xl bg-slate-900/95 flex items-center justify-center p-2.5 sm:p-5`}
        >
          {failedImageUrl === media.url ? (
            <div className="text-center space-y-2.5 px-4 py-8 text-slate-300">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/10 flex items-center justify-center">
                <ImageIcon className="w-6 h-6 text-indigo-300" />
              </div>
              <p className="text-sm font-semibold text-white">Không thể tải hình ảnh xem trước</p>
              <p className="text-xs text-slate-400 max-w-sm">
                Tệp ảnh có thể đã thay đổi đường dẫn hoặc không hỗ trợ hiển thị trực tiếp trên trình duyệt.
              </p>
            </div>
          ) : (
            <img
              key={media.url}
              src={media.url}
              alt={media.title || media.fileName || 'Hình ảnh minh chứng'}
              onError={() => setFailedImageUrl(media.url)}
              className={`max-w-full ${
                expanded ? 'max-h-[70dvh]' : 'max-h-[54dvh]'
              } w-auto h-auto object-contain rounded-lg shadow-xl transition-transform duration-200 select-none origin-center`}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
              }}
            />
          )}
        </div>
      )}

      {kind === 'video' && (
        <div className="w-full flex items-center justify-center rounded-xl bg-slate-950 p-1 sm:p-2 overflow-hidden">
          <video
            key={media.url}
            src={media.url}
            poster={media.poster}
            controls
            playsInline
            preload="metadata"
            className={`w-full ${
              expanded ? 'max-h-[74dvh]' : 'max-h-[58dvh]'
            } aspect-video object-contain rounded-lg`}
          >
            Trình duyệt của bạn không hỗ trợ phát video trực tiếp.
          </video>
        </div>
      )}

      {kind === 'audio' && (
        <div className="w-full rounded-xl bg-gradient-to-br from-[#141B45] via-[#1C2766] to-[#2B3B96] p-5 sm:p-8 text-white flex flex-col items-center justify-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shadow-lg">
            <Music className="w-7 h-7 sm:w-8 sm:h-8 text-indigo-200" />
          </div>
          <div className="text-center space-y-1 max-w-md px-2">
            <p className="text-sm font-bold text-white truncate">
              {media.fileName || media.title}
            </p>
            <p className="text-xs text-indigo-200">
              Trình phát âm thanh minh chứng học thuật / hội thảo
            </p>
          </div>
          <audio key={media.url} src={media.url} controls className="w-full max-w-md" />
        </div>
      )}

      {(kind === 'pdf' || kind === 'iframe') && (
        <div
          className={
            String(media.providerLabel || '').toLowerCase().includes('youtube')
              ? `w-full mx-auto aspect-video ${
                  expanded ? 'max-h-[75dvh]' : 'max-h-[58dvh]'
                } rounded-xl overflow-hidden border border-border bg-slate-950`
              : `w-full ${
                  expanded ? 'h-[75dvh]' : 'h-[54dvh] sm:h-[62dvh]'
                } rounded-xl overflow-hidden border border-border bg-surface-subtle`
          }
        >
          <iframe
            title={media.title || media.fileName || 'Xem tài liệu minh chứng'}
            src={media.embedUrl || media.url}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </div>
      )}

      {kind === 'external_cloud' && (
        <div className="w-full rounded-xl border border-dashed border-border bg-surface-subtle p-7 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-soft text-primary flex items-center justify-center">
            <Cloud className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <Badge variant="success">Liên kết Đám mây · 0 KB tải lên máy chủ</Badge>
            <p className="text-sm font-bold text-heading pt-1">
              {media.title || media.fileName}
            </p>
            <p className="text-xs text-muted-foreground break-all font-mono bg-card border border-border rounded-lg px-3 py-2">
              {externalTargetUrl}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Tài liệu được lưu trữ trực tiếp trên <strong>{media.providerLabel || 'Đám mây'}</strong>{' '}
              để tối ưu dung lượng cơ sở dữ liệu. Nhấn nút bên dưới để mở tài liệu gốc.
            </p>
          </div>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              leftIcon={copied ? Check : Copy}
              onClick={handleCopyUrl}
            >
              {copied ? 'Đã sao chép link' : 'Sao chép đường dẫn'}
            </Button>
            {externalTargetUrl && (
              <a href={externalTargetUrl} target="_blank" rel="noopener noreferrer">
                <Button size="sm" leftIcon={ExternalLink}>
                  Mở trên {media.providerLabel || 'Lưu trữ Đám mây'}
                </Button>
              </a>
            )}
          </div>
        </div>
      )}

      {kind === 'document' && (
        <div className="w-full rounded-xl border border-dashed border-border bg-surface-subtle p-8 sm:p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-accent-soft text-primary flex items-center justify-center">
            <FileSpreadsheet className="w-7 h-7" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <p className="text-sm font-bold text-heading break-all">
              {media.fileName || media.title}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Định dạng tài liệu văn phòng (DOCX / XLSX) hỗ trợ tải về máy để xem giữ nguyên định dạng bảng biểu và công thức gốc.
            </p>
          </div>
          {(media.downloadUrl || media.url) && (
            <div className="pt-1">
              <a href={media.downloadUrl || media.url} download={media.fileName || true}>
                <Button leftIcon={Download}>Tải tệp minh chứng về máy</Button>
              </a>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
