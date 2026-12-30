import { useRef, useState } from 'react';
import { Download, UploadCloud, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Alert } from '../ui/Alert.jsx';
import httpClient from '../../lib/httpClient.js';
import { toast } from '../../stores/toast.store.js';

/**
 * Hộp thoại Nhập dữ liệu từ Excel chuẩn UC09 (Dùng chung cho M03, M04, M05, M06, M07, M08):
 * 1. Tải tệp mẫu (.xlsx) -> 2. Tải lên & kiểm tra từng dòng -> 3. Xem trước dòng hợp lệ/lỗi -> 4. Xác nhận nhập dòng hợp lệ.
 */
export function ExcelImportModal({
  open,
  onClose,
  title = 'Nhập dữ liệu từ Excel (UC09)',
  templateEndpoint,
  previewEndpoint,
  importEndpoint,
  onImported,
}) {
  const fileRef = useRef(null);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleClose = () => {
    setPreview(null);
    if (fileRef.current) fileRef.current.value = '';
    onClose?.();
  };

  const handleDownloadTemplate = () => {
    const base = import.meta.env.VITE_API_BASE_URL || '/api';
    window.open(`${base}${templateEndpoint}`, '_blank');
  };

  const handleUploadPreview = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setChecking(true);
    setPreview(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await httpClient.post(previewEndpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreview(res.data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setChecking(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!preview?.validRows?.length) return;
    setImporting(true);
    try {
      const payload = {
        rows: preview.validRows.map((r) => r.data),
      };
      const res = await httpClient.post(importEndpoint, payload);
      toast.success(res.message || 'Nhập dữ liệu Excel thành công.');
      onImported?.();
      handleClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={title}
      description="Hệ thống kiểm tra từng dòng dữ liệu trước khi lưu chính thức vào cơ sở dữ liệu."
      size="xl"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={handleClose} disabled={importing}>
            Hủy bỏ
          </Button>
          {preview?.validRows?.length > 0 && (
            <Button size="sm" loading={importing} onClick={handleConfirmImport}>
              Xác nhận nhập {preview.validRows.length} dòng hợp lệ
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-5">
        <div className="p-4 rounded-xl bg-surface-subtle border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-muted-foreground space-y-0.5">
            <p className="font-bold text-heading text-sm">Bước 1: Tải biểu mẫu &amp; Chọn tệp Excel (.xlsx)</p>
            <p>Điền dữ liệu theo đúng cột của tệp mẫu, sau đó tải tệp lên để xem trước kết quả kiểm tra.</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" leftIcon={Download} onClick={handleDownloadTemplate}>
              Tải tệp mẫu
            </Button>

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              onChange={handleUploadPreview}
              className="hidden"
            />
            <Button
              variant="primary"
              size="sm"
              leftIcon={UploadCloud}
              loading={checking}
              onClick={() => fileRef.current?.click()}
            >
              Chọn tệp .xlsx kiểm tra
            </Button>
          </div>
        </div>

        {preview && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant="indigo">Tổng số dòng đọc được: {preview.summary?.totalRows || 0}</Badge>
              <Badge variant="success">Hợp lệ: {preview.summary?.validCount || 0} dòng</Badge>
              <Badge variant={preview.summary?.invalidCount > 0 ? 'danger' : 'neutral'}>
                Dòng lỗi: {preview.summary?.invalidCount || 0} dòng
              </Badge>
            </div>

            {preview.invalidRows?.length > 0 && (
              <div className="space-y-2">
                <Alert variant="warning">
                  Phát hiện <strong>{preview.invalidRows.length} dòng chưa hợp lệ</strong>. Bạn có thể hủy để sửa tệp hoặc chỉ xác nhận nhập các dòng hợp lệ.
                </Alert>
                <div className="max-h-48 overflow-y-auto rounded-xl border border-red-200 dark:border-rose-500/35">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-red-50 text-red-900 dark:bg-rose-500/18 dark:text-rose-200 font-semibold sticky top-0">
                      <tr>
                        <th className="px-3 py-2 w-20">Dòng</th>
                        <th className="px-3 py-2 w-44">Mã / Dữ liệu</th>
                        <th className="px-3 py-2">Lý do lỗi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-100 dark:divide-rose-500/20 bg-card">
                      {preview.invalidRows.map((item) => (
                        <tr key={item.rowNumber}>
                          <td className="px-3 py-2 font-mono font-semibold text-red-700 dark:text-rose-300">#{item.rowNumber}</td>
                          <td className="px-3 py-2 font-medium text-foreground">
                            {item.raw?.code || item.raw?.fullName || '—'}
                          </td>
                          <td className="px-3 py-2 text-red-700 dark:text-rose-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{item.reasons.join('; ')}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {preview.validRows?.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-heading flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Xem trước các dòng hợp lệ sẽ được lưu ({preview.validRows.length} dòng):</span>
                </p>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-border">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-subtle text-muted-foreground font-semibold sticky top-0">
                      <tr>
                        <th className="px-3 py-2 w-16">Dòng</th>
                        <th className="px-3 py-2">Mã số</th>
                        <th className="px-3 py-2">Tên / Nội dung chính</th>
                        <th className="px-3 py-2">Phân loại / Đơn vị</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70 bg-card">
                      {preview.validRows.map((item) => (
                        <tr key={item.rowNumber}>
                          <td className="px-3 py-2 font-mono text-muted-foreground">#{item.rowNumber}</td>
                          <td className="px-3 py-2 font-mono font-semibold text-primary">{item.data.code}</td>
                          <td className="px-3 py-2 font-medium text-foreground">
                            {item.data.fullName || item.data.name || item.data.title}
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {[item.data.personType, item.data.unitName].filter(Boolean).join(' · ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
