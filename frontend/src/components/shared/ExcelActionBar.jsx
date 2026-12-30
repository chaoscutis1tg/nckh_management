import { useState } from 'react';
import { Upload, Download, FileText } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { OfficialReportModal } from './OfficialReportModal.jsx';

/**
 * Cụm nút thao tác Nhập Excel (UC09), Xuất Excel chuẩn Quốc hiệu (UC10) & Xuất Báo cáo Hành chính Word/PDF trình Cấp trên.
 */
export function ExcelActionBar({
  onImportClick,
  onExportClick,
  exporting = false,
  reportScope = 'executive',
  reportUnitId = '',
}) {
  const [reportOpen, setReportOpen] = useState(false);

  if (!onImportClick && !onExportClick) return null;

  return (
    <>
      <div className="inline-flex flex-wrap items-center gap-1.5 sm:gap-2">
        {onImportClick && (
          <Button variant="outline" size="sm" leftIcon={Upload} onClick={onImportClick} className="sm:min-h-10 sm:px-3.5">
            Nhập Excel
          </Button>
        )}
        {onExportClick && (
          <>
            <Button
              variant="outline"
              size="sm"
              leftIcon={Download}
              onClick={onExportClick}
              loading={exporting}
              className="sm:min-h-10 sm:px-3.5"
              title="Tải bảng Excel (.xlsx) có sẵn Quốc hiệu, Tiêu ngữ và Khối chữ ký"
            >
              Xuất Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={FileText}
              onClick={() => setReportOpen(true)}
              className="sm:min-h-10 sm:px-3.5"
              title="Mở biểu mẫu Báo cáo Hành chính chuẩn Nghị định 30/2020/NĐ-CP để xuất Word (.doc) hoặc In PDF A4 trình cấp trên"
            >
              Báo cáo Hành chính
            </Button>
          </>
        )}
      </div>

      {onExportClick && (
        <OfficialReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          initialScope={reportScope}
          initialUnitId={reportUnitId}
        />
      )}
    </>
  );
}
