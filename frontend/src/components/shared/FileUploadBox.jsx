import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Music,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { Input } from '../ui/Input.jsx';
import { Select } from '../ui/Select.jsx';
import { MediaPreviewModal } from './MediaPreviewModal.jsx';
import {
  buildDefaultCloudTitle,
  isValidHttpUrl,
  normalizeCloudUrl,
  parseCloudLinkInfo,
} from '../../lib/cloudLinks.js';
import { formatFileSize } from '../../lib/formatters.js';

const EVIDENCE_TYPE_OPTIONS = [
  { value: 'thuyet_minh', label: 'Thuyết minh' },
  { value: 'de_cuong', label: 'Đề cương' },
  { value: 'quyet_dinh', label: 'Quyết định' },
  { value: 'bai_bao', label: 'Bài báo / Toàn văn' },
  { value: 'bang_cap', label: 'Bằng cấp / Văn bằng' },
  { value: 'hop_dong', label: 'Hợp đồng' },
  { value: 'khac', label: 'Tư liệu Đa phương tiện' },
];

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_EXT = [
  '.pdf',
  '.docx',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.mp4',
  '.webm',
  '.mp3',
];

function getLocalFileIcon(name = '') {
  const lower = name.toLowerCase();
  if (/\.(jpg|jpeg|png|webp)$/.test(lower)) return ImageIcon;
  if (/\.(mp4|webm)$/.test(lower)) return Film;
  if (/\.mp3$/.test(lower)) return Music;
  return FileText;
}

/**
 * Hộp đính kèm tệp minh chứng vật lý (<= 25 MB, hỗ trợ Kéo & Thả) HOẶC dẫn Link lưu trữ Đám mây (Google Drive, OneDrive, Dropbox...)
 * dùng chung cho toàn bộ biểu mẫu F01–F09 (UC08).
 */
export function FileUploadBox({ files = [], onChange, defaultEvidenceType = 'quyet_dinh' }) {
  const inputRef = useRef(null);
  const [mode, setMode] = useState('file'); // 'file' | 'link'
  const [evidenceType, setEvidenceType] = useState(defaultEvidenceType);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  useEffect(() => {
    return () => {
      if (previewItem?.url && previewItem?.isLocalBlob) {
        URL.revokeObjectURL(previewItem.url);
      }
    };
  }, [previewItem]);

  const detectedCloud = linkUrl.trim() ? parseCloudLinkInfo(linkUrl) : null;

  const appendSelectedFileList = (selectedList) => {
    setError(null);
    const next = [...files];

    for (const file of selectedList) {
      const lower = file.name.toLowerCase();
      if (!ALLOWED_EXT.some((ext) => lower.endsWith(ext))) {
        setError(
          `Tệp "${file.name}" sai định dạng. Hỗ trợ PDF, DOCX, XLSX, JPG, PNG, WEBP, MP4, WEBM, MP3.`
        );
        continue;
      }
      if (file.size > MAX_BYTES) {
        setError(
          `Tệp "${file.name}" vượt quá giới hạn 25 MB. Gợi ý: Tải lên Google Drive/Cloud và chọn tab "Dẫn link Drive / Cloud".`
        );
        continue;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        storageType: 'local',
        file,
        name: file.name,
        size: file.size,
        mimeType: file.type,
        evidenceType,
      });
    }

    onChange?.(next);
  };

  const handleSelectFiles = (e) => {
    appendSelectedFileList(Array.from(e.target.files || []));
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleDropFiles = (e) => {
    e.preventDefault();
    setDragging(false);
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length > 0) {
      appendSelectedFileList(dropped);
    }
  };

  const handleAddCloudLink = () => {
    setError(null);
    const cleanUrl = normalizeCloudUrl(linkUrl);
    if (!cleanUrl || !isValidHttpUrl(cleanUrl)) {
      setError(
        'Vui lòng nhập đường dẫn lưu trữ đám mây hợp lệ (VD: https://drive.google.com/... , OneDrive, Dropbox, iCloud...).'
      );
      return;
    }

    const typeLabel =
      EVIDENCE_TYPE_OPTIONS.find((o) => o.value === evidenceType)?.label || 'Minh chứng';
    const cloudInfo = parseCloudLinkInfo(cleanUrl);
    const displayTitle = linkTitle.trim() || buildDefaultCloudTitle(cleanUrl, typeLabel);

    onChange?.([
      ...files,
      {
        id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        storageType: 'link',
        externalUrl: cleanUrl,
        providerLabel: cloudInfo.providerLabel,
        name: displayTitle,
        size: 0,
        evidenceType,
      },
    ]);

    setLinkUrl('');
    setLinkTitle('');
  };

  const handleLinkKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddCloudLink();
    }
  };

  const handlePreviewItem = (item) => {
    if (item?.storageType === 'link' && item?.externalUrl) {
      const info = parseCloudLinkInfo(item.externalUrl);
      const typeLabel =
        EVIDENCE_TYPE_OPTIONS.find((o) => o.value === item.evidenceType)?.label || 'Minh chứng';
      setPreviewItem({
        title: item.name,
        fileName: item.name,
        url: info.url,
        externalUrl: info.url,
        embedUrl: info.embedUrl,
        kind: info.embedKind,
        isCloudLink: true,
        providerLabel: info.providerLabel,
        subtitle: `${typeLabel} · Lưu trên ${info.providerLabel}`,
      });
      return;
    }

    if (!item?.file) return;
    if (previewItem?.url && previewItem?.isLocalBlob) {
      URL.revokeObjectURL(previewItem.url);
    }
    const blobUrl = URL.createObjectURL(item.file);
    setPreviewItem({
      title: item.name,
      fileName: item.name,
      url: blobUrl,
      mimeType: item.mimeType || item.file.type,
      sizeBytes: item.size,
      isLocalBlob: true,
    });
  };

  const handleClosePreview = () => {
    if (previewItem?.url && previewItem?.isLocalBlob) {
      URL.revokeObjectURL(previewItem.url);
    }
    setPreviewItem(null);
  };

  const handleRemove = (id) => {
    onChange?.(files.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-3">
      <div className="@container p-4 rounded-xl border border-dashed border-border bg-surface-subtle space-y-3.5">
        {/* Thanh chọn chế độ: Tải tệp máy chủ hoặc Dẫn link Drive / Cloud nhẹ DB */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Phương thức lưu trữ minh chứng"
            className="inline-flex rounded-xl bg-card border border-border p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'file'}
              onClick={() => {
                setMode('file');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'file'
                  ? 'bg-primary text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-heading'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Tải tệp lên (≤ 25 MB)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'link'}
              onClick={() => {
                setMode('link');
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'link'
                  ? 'bg-primary text-white shadow-2xs'
                  : 'text-muted-foreground hover:text-heading'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Dẫn link Drive / Cloud</span>
            </button>
          </div>

          <span className="text-[11px] text-muted-foreground">
            {mode === 'link'
              ? 'Google Drive · OneDrive · SharePoint · Dropbox · 0 KB máy chủ'
              : 'Kết hợp được cả tệp tải lên và link đám mây'}
          </span>
        </div>

        {mode === 'file' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-1 @[440px]:grid-cols-[200px_1fr] gap-3 items-start">
              <Select
                label="Loại tệp minh chứng"
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                options={EVIDENCE_TYPE_OPTIONS}
              />

              <div className="space-y-1.5 min-w-0">
                <span className="block text-[13px] font-semibold text-heading">
                  Tệp đính kèm từ thiết bị
                </span>
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3"
                  onChange={handleSelectFiles}
                  className="hidden"
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={handleDropFiles}
                  className={`min-h-11 px-3.5 py-2 rounded-xl border bg-card flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    dragging
                      ? 'border-primary ring-2 ring-primary/20 bg-accent-soft/60'
                      : 'border-input-border hover:border-primary/60 hover:bg-accent-soft/40'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                    <UploadCloud className="w-4 h-4 text-primary shrink-0" />
                    <span className="truncate font-medium">
                      Kéo thả tệp vào đây hoặc bấm để chọn tệp từ máy
                    </span>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-accent-soft text-primary text-xs font-semibold shrink-0">
                    Chọn tệp
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11.5px] text-muted-foreground">
              Định dạng hỗ trợ: PDF, DOCX, XLSX, Ảnh (JPG/PNG/WEBP), Video/Audio (MP4/WEBM/MP3) · Tối đa 25 MB/tệp.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <Input
              label="Đường dẫn lưu trữ đám mây (Google Drive / OneDrive / Dropbox / iCloud) *"
              placeholder="https://drive.google.com/file/d/..."
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={handleLinkKeyDown}
              rightAddon={
                detectedCloud && isValidHttpUrl(linkUrl) ? (
                  <span className="px-1.5 py-0.5 rounded bg-accent-soft text-primary text-[10.5px] font-semibold">
                    {detectedCloud.providerLabel}
                  </span>
                ) : null
              }
            />

            <div className="grid grid-cols-1 @[420px]:grid-cols-[185px_1fr_auto] gap-3 items-end">
              <Select
                label="Loại minh chứng"
                value={evidenceType}
                onChange={(e) => setEvidenceType(e.target.value)}
                options={EVIDENCE_TYPE_OPTIONS}
              />
              <Input
                label="Tên hiển thị (Tùy chọn)"
                placeholder="VD: Toàn văn PDF trên Google Drive"
                value={linkTitle}
                onChange={(e) => setLinkTitle(e.target.value)}
                onKeyDown={handleLinkKeyDown}
              />
              <Button
                type="button"
                variant="secondary"
                size="md"
                leftIcon={Plus}
                onClick={handleAddCloudLink}
                className="shrink-0 w-full @[420px]:w-auto"
              >
                Gắn link
              </Button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
          {files.map((item) => {
            const isCloud = item.storageType === 'link';
            const typeLabel =
              EVIDENCE_TYPE_OPTIONS.find((o) => o.value === item.evidenceType)?.label ||
              item.evidenceType;
            const ItemIcon = isCloud ? Link2 : getLocalFileIcon(item.name);

            return (
              <li
                key={item.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-surface-subtle transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon
                    className={`w-4 h-4 shrink-0 ${isCloud ? 'text-teal-600 dark:text-teal-400' : 'text-primary'}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{item.name}</p>
                    {isCloud && (
                      <p className="text-[11px] text-muted-foreground truncate max-w-md font-mono">
                        {item.externalUrl}
                      </p>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded bg-muted text-heading font-medium shrink-0">
                    {typeLabel}
                  </span>
                  {isCloud ? (
                    <Badge variant="success" className="shrink-0">
                      {item.providerLabel || 'Cloud'} · 0 KB
                    </Badge>
                  ) : (
                    <span className="text-muted-foreground shrink-0">
                      {formatFileSize(item.size)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePreviewItem(item)}
                    aria-label={`Xem trước ${item.name}`}
                    title="Xem trước trong ứng dụng"
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-accent-soft transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  </button>
                  {isCloud && item.externalUrl && (
                    <a
                      href={item.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Mở liên kết đám mây ở tab mới"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/15 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Xóa ${item.name}`}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <MediaPreviewModal
        open={Boolean(previewItem)}
        onClose={handleClosePreview}
        media={previewItem}
      />
    </div>
  );
}
