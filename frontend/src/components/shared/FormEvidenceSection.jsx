import { Paperclip } from 'lucide-react';
import { EvidenceManager } from './EvidenceManager.jsx';
import { FileUploadBox } from './FileUploadBox.jsx';

/**
 * Khối đính kèm tệp minh chứng trực tiếp ngay bên trong mọi biểu mẫu F01–F09 (UC05, UC06, UC08):
 * - Chế độ Thêm mới (recordId chưa có): Dùng FileUploadBox chọn tệp / gắn link Cloud, lưu hồ sơ xong tự động đính kèm.
 * - Chế độ Chỉnh sửa (recordId đã có): Dùng EvidenceManager quản lý, xem trước đa phương tiện & tải thêm trực tiếp.
 */
export function FormEvidenceSection({
  refModule,
  recordId = null,
  pendingFiles = [],
  onPendingFilesChange,
  canEdit = true,
  defaultEvidenceType = 'quyet_dinh',
  title = 'Tệp minh chứng & Tư liệu đính kèm hồ sơ (UC08)',
}) {
  return (
    <div className="pt-4 border-t border-border space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-primary shrink-0" />
          <span>{title}</span>
        </p>
        <span className="text-[11px] text-muted-foreground">
          {recordId
            ? 'Tải tệp hoặc gắn link Drive/Cloud trực tiếp'
            : 'Tự động đính kèm ngay khi bấm Lưu'}
        </span>
      </div>

      {recordId ? (
        <EvidenceManager refModule={refModule} refId={recordId} canEdit={canEdit} />
      ) : (
        <FileUploadBox
          files={pendingFiles}
          onChange={onPendingFilesChange}
          defaultEvidenceType={defaultEvidenceType}
        />
      )}
    </div>
  );
}
