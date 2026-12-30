import { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Button,
  DataTable,
  ExcelActionBar,
  Modal,
  PageHeader,
  SearchFilterBar,
} from '../../components/index.js';
import { useDebounce } from '../../hooks/useDebounce.js';

/**
 * Khung trang chuẩn (Standard Workspace Page Template) dùng chung cho các phân hệ M01–M11:
 * Đảm bảo bảng hiển thị full màn hình, phân trang chuẩn và tìm kiếm giữ 500ms.
 */
export function ModuleWorkspaceTemplate({
  code,
  title,
  description,
  phase,
  formCode,
  columns,
}) {
  const [keyword, setKeyword] = useState('');
  useDebounce(keyword, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [createOpen, setCreateOpen] = useState(false);

  const defaultColumns = columns || [
    { key: 'code', header: 'Mã hồ sơ' },
    { key: 'name', header: 'Tên / Trích yếu' },
    { key: 'unit', header: 'Đơn vị quản lý' },
    { key: 'year', header: 'Năm', align: 'center' },
    { key: 'status', header: 'Trạng thái', align: 'center' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        code={`${code} · Đợt ${phase}`}
        title={title}
        description={description}
        actions={
          <>
            <ExcelActionBar onImportClick={() => {}} onExportClick={() => {}} />
            <Button leftIcon={Plus} onClick={() => setCreateOpen(true)}>
              Thêm mới hồ sơ
            </Button>
          </>
        }
      />

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(val) => {
          setKeyword(val);
          setPage(1);
        }}
        onReset={() => {
          setKeyword('');
          setPage(1);
        }}
      />

      <DataTable
        columns={defaultColumns}
        data={[]}
        emptyTitle={`Phân hệ ${code} (${title}) đã sẵn sàng khung giao diện`}
        emptyDescription={`Sử dụng bộ Shared Components (SearchFilterBar 500ms, DataTable full màn hình, Pagination${
          formCode ? `, biểu mẫu ${formCode}` : ''
        }) để kết nối API ở Đợt ${phase}.`}
        pagination={{
          page,
          limit,
          total: 0,
          onPageChange: setPage,
          onLimitChange: setLimit,
        }}
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={`Khởi tạo hồ sơ – ${title}`}
        description={formCode ? `Biểu mẫu đặc tả ${formCode}` : `Phân hệ ${code}`}
        footer={
          <Button size="sm" onClick={() => setCreateOpen(false)}>
            Đóng
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          Biểu mẫu chi tiết của phân hệ <strong>{code}</strong> sẽ được triển khai ở{' '}
          <strong>Đợt {phase}</strong> theo Checklist dự án.
        </p>
      </Modal>
    </div>
  );
}
