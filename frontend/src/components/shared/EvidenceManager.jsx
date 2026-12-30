import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Cloud,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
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
import { Spinner } from '../ui/Spinner.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { MediaPreviewModal } from './MediaPreviewModal.jsx';
import { Pagination } from './Pagination.jsx';
import {
  buildDefaultCloudTitle,
  isValidHttpUrl,
  normalizeCloudUrl,
  parseCloudLinkInfo,
} from '../../lib/cloudLinks.js';
import httpClient from '../../lib/httpClient.js';
import { formatDateVN, formatFileSize } from '../../lib/formatters.js';
import { toast } from '../../stores/toast.store.js';

const EVIDENCE_OPTIONS = [
  { value: 'thuyet_minh', label: 'Thuyết minh' },
  { value: 'de_cuong', label: 'Đề cương' },
  { value: 'quyet_dinh', label: 'Quyết định' },
  { value: 'bai_bao', label: 'Bài báo / Toàn văn' },
  { value: 'bang_cap', label: 'Bằng cấp / Văn bằng' },
  { value: 'hop_dong', label: 'Hợp đồng' },
  { value: 'khac', label: 'Tài liệu / Đa phương tiện khác' },
];

function getFileVisualIcon(att) {
  if (att?.storageType === 'link') return Link2;
  const mime = String(att?.mimeType || '').toLowerCase();
  const name = String(att?.originalName || '').toLowerCase();
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/.test(name)) return ImageIcon;
  if (mime.startsWith('video/') || /\.(mp4|webm)$/.test(name)) return Film;
  if (mime.startsWith('audio/') || /\.(mp3|wav)$/.test(name)) return Music;
  if (/\.xlsx$/.test(name)) return FileSpreadsheet;
  return FileText;
}

/**
 * Trình quản lý tệp minh chứng vật lý (<= 25 MB) & Liên kết lưu trữ Đám mây (Google Drive, OneDrive, Cloud...)
 * trực tiếp gắn với từng hồ sơ (UC08 - M03 → M10).
 */
export function EvidenceManager({ refModule, refId, canEdit = true }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [mode, setMode] = useState('file'); // 'file' | 'link'
  const [evidenceType, setEvidenceType] = useState('quyet_dinh');
  const [uploading, setUploading] = useState(false);

  const [linkUrl, setLinkUrl] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const [deletingItem, setDeletingItem] = useState(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [previewMedia, setPreviewMedia] = useState(null);
  const [brokenThumbIds, setBrokenThumbIds] = useState(() => ({}));
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const queryKey = ['attachments', refModule, refId, { page, limit }];

  const { data, isLoading } = useQuery({
    queryKey,
    enabled: Boolean(refModule && refId),
    queryFn: () =>
      httpClient.get('/attachments', {
        params: { refModule, refId, page, limit },
      }),
  });

  const attachments = data?.data || [];
  const totalAttachments = data?.meta?.total ?? attachments.length;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
  const detectedCloud = linkUrl.trim() ? parseCloudLinkInfo(linkUrl) : null;

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('refModule', refModule);
      formData.append('refId', refId);
      formData.append('evidenceType', evidenceType);
      files.forEach((f) => formData.append('files', f));

      const res = await httpClient.post('/attachments', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(res.message);
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['attachments', refModule, refId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAttachCloudLink = async () => {
    const cleanUrl = normalizeCloudUrl(linkUrl);
    if (!cleanUrl || !isValidHttpUrl(cleanUrl)) {
      toast.error(
        'Vui lòng nhập đường dẫn đám mây hợp lệ (VD: https://drive.google.com/... , OneDrive, Dropbox, iCloud...).'
      );
      return;
    }

    const typeLabel =
      EVIDENCE_OPTIONS.find((o) => o.value === evidenceType)?.label || 'Minh chứng';
    const displayTitle = linkTitle.trim() || buildDefaultCloudTitle(cleanUrl, typeLabel);

    setSavingLink(true);
    try {
      const res = await httpClient.post('/attachments/links', {
        refModule,
        refId,
        links: [
          {
            url: cleanUrl,
            title: displayTitle,
            evidenceType,
          },
        ],
      });
      toast.success(res.message);
      setLinkUrl('');
      setLinkTitle('');
      setPage(1);
      queryClient.invalidateQueries({ queryKey: ['attachments', refModule, refId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingLink(false);
    }
  };

  const handleLinkKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAttachCloudLink();
    }
  };

  const handleOpenPreview = (att, typeLabel, inlineUrl, downloadUrl) => {
    if (att.storageType === 'link' && att.externalUrl) {
      const info = parseCloudLinkInfo(att.externalUrl);
      setPreviewMedia({
        title: att.originalName,
        fileName: att.originalName,
        url: info.url,
        externalUrl: info.url,
        embedUrl: info.embedUrl,
        kind: info.embedKind,
        isCloudLink: true,
        providerLabel: info.providerLabel,
        subtitle: `${typeLabel} · Lưu trữ trên ${info.providerLabel}`,
      });
      return;
    }

    setPreviewMedia({
      title: att.originalName,
      fileName: att.originalName,
      url: inlineUrl,
      downloadUrl,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes,
      subtitle: `${typeLabel} · ${formatFileSize(att.sizeBytes)}`,
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeletingLoading(true);
    try {
      await httpClient.delete(`/attachments/${deletingItem._id}`);
      toast.success('Đã xóa minh chứng đính kèm.');
      queryClient.invalidateQueries({ queryKey: ['attachments', refModule, refId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      queryClient.invalidateQueries({ queryKey: ['student-projects'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
      setDeletingItem(null);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeletingLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="@container p-3.5 rounded-xl border border-dashed border-border bg-surface-subtle space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Phương thức thêm minh chứng"
              className="inline-flex rounded-xl bg-card border border-border p-1 shadow-2xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'file'}
                onClick={() => setMode('file')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'file'
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-muted-foreground hover:text-heading'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Tải tệp (≤ 25 MB)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'link'}
                onClick={() => setMode('link')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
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
                ? 'Google Drive, OneDrive, SharePoint, Dropbox, iCloud... (Nhẹ DB)'
                : 'PDF, DOCX, XLSX, Ảnh, Video, Audio ≤ 25 MB'}
            </span>
          </div>

          {mode === 'file' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 @[420px]:grid-cols-[185px_1fr] gap-2.5 items-start">
                <Select
                  label="Loại minh chứng (UC08)"
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value)}
                  options={EVIDENCE_OPTIONS}
                />

                <div className="space-y-1.5 min-w-0">
                  <span className="block text-[13px] font-semibold text-heading">
                    Tệp đính kèm từ thiết bị
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.webp,.mp4,.webm,.mp3"
                    onChange={handleUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-11 px-3.5 py-2 rounded-xl border border-input-border bg-card hover:border-primary/60 hover:bg-accent-soft/50 flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer disabled:opacity-60"
                  >
                    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground min-w-0">
                      <UploadCloud className="w-4 h-4 text-primary shrink-0" />
                      <span className="truncate font-medium">
                        {uploading ? 'Đang tải tệp lên máy chủ...' : 'Bấm để chọn tệp tải lên máy chủ'}
                      </span>
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-accent-soft text-primary text-xs font-semibold shrink-0">
                      Chọn tệp
                    </span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Hỗ trợ PDF, DOCX, XLSX, Ảnh (JPG/PNG/WEBP), Video/Audio (MP4/WEBM/MP3) · Tối đa 25 MB/tệp.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <Input
                label="Đường dẫn lưu trữ đám mây (Drive / OneDrive / Dropbox / iCloud) *"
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

              <div className="grid grid-cols-1 @[420px]:grid-cols-[170px_1fr_auto] gap-2.5 items-end">
                <Select
                  label="Loại minh chứng"
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value)}
                  options={EVIDENCE_OPTIONS}
                />
                <Input
                  label="Tên hiển thị (Tùy chọn)"
                  placeholder="VD: Thư mục minh chứng Drive"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  onKeyDown={handleLinkKeyDown}
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  leftIcon={Plus}
                  loading={savingLink}
                  onClick={handleAttachCloudLink}
                  className="shrink-0 w-full @[420px]:w-auto"
                >
                  Lưu link
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="py-6 flex justify-center text-primary">
          <Spinner />
        </div>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-muted-foreground py-4 text-center border border-border/70 rounded-xl bg-surface-subtle">
          Chưa có tệp minh chứng hoặc liên kết đám mây nào được đính kèm.
        </p>
      ) : (
        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <ul className="divide-y divide-border">
            {attachments.map((att) => {
              const isCloud = att.storageType === 'link' && Boolean(att.externalUrl);
              const cloudInfo = isCloud ? parseCloudLinkInfo(att.externalUrl) : null;
              const typeLabel =
                EVIDENCE_OPTIONS.find((o) => o.value === att.evidenceType)?.label ||
                att.evidenceType;
              const downloadUrl = `${apiBase}/attachments/${att._id}/download`;
              const inlineUrl = `${downloadUrl}?inline=1`;
              const FileIcon = getFileVisualIcon(att);
              const isImage =
                !isCloud &&
                !brokenThumbIds[att._id] &&
                (String(att.mimeType || '').startsWith('image/') ||
                  /\.(jpg|jpeg|png|webp)$/i.test(att.originalName || ''));

              return (
                <li
                  key={att._id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-surface-subtle transition-colors"
                >
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    {isImage ? (
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(att, typeLabel, inlineUrl, downloadUrl)}
                        className="w-10 h-10 rounded-lg overflow-hidden border border-border bg-muted shrink-0 cursor-pointer group"
                        title="Nhấn để phóng to ảnh"
                      >
                        <img
                          src={inlineUrl}
                          alt={att.originalName}
                          loading="lazy"
                          onError={() =>
                            setBrokenThumbIds((prev) => ({ ...prev, [att._id]: true }))
                          }
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-200"
                        />
                      </button>
                    ) : (
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                          isCloud
                            ? 'bg-teal-50 text-teal-700 border border-teal-200/70 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30'
                            : 'bg-accent-soft text-primary'
                        }`}
                      >
                        <FileIcon className="w-4 h-4" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => handleOpenPreview(att, typeLabel, inlineUrl, downloadUrl)}
                        className="font-semibold text-foreground hover:text-primary truncate block max-w-full text-left cursor-pointer"
                      >
                        {att.originalName}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-muted-foreground">
                        <span className="px-1.5 py-0.5 rounded bg-muted text-heading font-medium">
                          {typeLabel}
                        </span>
                        {isCloud ? (
                          <Badge variant="success">
                            {cloudInfo?.providerLabel || 'Cloud Link'} · Đám mây
                          </Badge>
                        ) : (
                          <span>{formatFileSize(att.sizeBytes)}</span>
                        )}
                        <span>· {formatDateVN(att.createdAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(att, typeLabel, inlineUrl, downloadUrl)}
                      aria-label={`Xem trực tiếp ${att.originalName}`}
                      title="Xem trực tiếp trong ứng dụng"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-accent-soft transition-colors cursor-pointer"
                    >
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    </button>
                    {isCloud ? (
                      <a
                        href={att.externalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Mở liên kết ${att.originalName}`}
                        title={`Mở trên ${cloudInfo?.providerLabel || 'Đám mây'}`}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-500/15 transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" aria-hidden="true" />
                      </a>
                    ) : (
                      <a
                        href={downloadUrl}
                        aria-label={`Tải về ${att.originalName}`}
                        title="Tải về máy"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-accent-soft transition-colors"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                      </a>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setDeletingItem(att)}
                        aria-label={`Xóa minh chứng ${att.originalName}`}
                        title="Xóa minh chứng"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            compact
            page={page}
            limit={limit}
            total={totalAttachments}
            onPageChange={setPage}
            onLimitChange={setLimit}
          />
        </div>
      )}

      <MediaPreviewModal
        open={Boolean(previewMedia)}
        onClose={() => setPreviewMedia(null)}
        media={previewMedia}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        loading={deletingLoading}
        title="Xóa minh chứng đính kèm"
        description={`Bạn có chắc chắn muốn xóa "${deletingItem?.originalName}" khỏi hồ sơ này?`}
        confirmText="Xóa minh chứng"
      />
    </div>
  );
}
