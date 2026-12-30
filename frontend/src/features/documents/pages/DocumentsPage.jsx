import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  EvidenceManager,
  ExcelActionBar,
  ExcelImportModal,
  FormEvidenceSection,
  Input,
  Modal,
  PageHeader,
  SearchFilterBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { uploadPendingEvidenceFiles } from '../../../lib/evidenceUpload.js';
import { formatDateVN } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { documentsApi } from '../api/documents.api.js';

const ISSUING_LEVELS = [
  { value: 'phong', label: 'Cấp Phòng QLKH&XB' },
  { value: 'truong', label: 'Cấp Trường' },
  { value: 'bo', label: 'Cấp Bộ / Ngành' },
  { value: 'nha_nuoc', label: 'Cấp Nhà nước' },
];

const CATEGORY_OPTIONS = [
  { value: 'quy_che', label: 'Quy chế / Quy định' },
  { value: 'quyet_dinh', label: 'Quyết định' },
  { value: 'thong_tu', label: 'Thông tư' },
  { value: 'nghi_dinh', label: 'Nghị định / Luật' },
  { value: 'huong_dan', label: 'Hướng dẫn nghiệp vụ' },
  { value: 'thong_bao', label: 'Thông báo' },
  { value: 'cong_van', label: 'Công văn' },
  { value: 'khac', label: 'Văn bản khác' },
];

const STATUS_OPTIONS = [
  { value: 'con_hieu_luc', label: 'Còn hiệu lực' },
  { value: 'chua_hieu_luc', label: 'Chưa đến ngày hiệu lực' },
  { value: 'het_hieu_luc', label: 'Hết hiệu lực' },
  { value: 'bi_thay_the', label: 'Đã bị thay thế' },
];

const emptyDocForm = () => ({
  code: '',
  documentNumber: '',
  title: '',
  issuingLevel: 'truong',
  documentCategory: 'quyet_dinh',
  issuingAgency: 'Trường Đại học Victoria Hòa Bình',
  signerName: '',
  issuedDate: new Date().toISOString().slice(0, 10),
  effectiveDate: new Date().toISOString().slice(0, 10),
  expirationDate: '',
  status: 'con_hieu_luc',
  replacedByNote: '',
});

export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isStudent = user?.role === 'student';
  const isReadOnlyViewer = !canWrite;

  const [levelTab, setLevelTab] = useUrlState('level', '');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [categoryFilter, setCategoryFilter] = useUrlState('cat', '');
  const [statusFilter, setStatusFilter] = useUrlState('status', '');
  const [sortBy, setSortBy] = useUrlState('sort', 'issued_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyDocForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const listQuery = useQuery({
    queryKey: [
      'documents',
      {
        page,
        limit,
        keyword: debouncedKw,
        issuingLevel: levelTab,
        documentCategory: categoryFilter,
        status: statusFilter,
        sortBy,
        includeDeleted,
      },
    ],
    queryFn: () =>
      documentsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        issuingLevel: levelTab || undefined,
        documentCategory: categoryFilter || undefined,
        status: statusFilter || undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const suggestCode = async (lvl = form.issuingLevel) => {
    try {
      const res = await documentsApi.suggestCode({ issuingLevel: lvl });
      if (res?.data?.code) setForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = emptyDocForm();
    if (levelTab) next.issuingLevel = levelTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode(next.issuingLevel);
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    setForm({
      code: row.code || '',
      documentNumber: row.documentNumber || '',
      title: row.title || '',
      issuingLevel: row.issuingLevel || 'truong',
      documentCategory: row.documentCategory || 'quyet_dinh',
      issuingAgency: row.issuingAgency || '',
      signerName: row.signerName || '',
      issuedDate: row.issuedDate ? String(row.issuedDate).slice(0, 10) : '',
      effectiveDate: row.effectiveDate ? String(row.effectiveDate).slice(0, 10) : '',
      expirationDate: row.expirationDate ? String(row.expirationDate).slice(0, 10) : '',
      status: row.status || 'con_hieu_luc',
      replacedByNote: row.replacedByNote || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const res = editingItem
        ? await documentsApi.update(editingItem._id, {
            ...form,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await documentsApi.create(form);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M10', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      if (err.errors) setFieldErrors(err.errors);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingItem) return;
    try {
      await documentsApi.softDelete(deletingItem._id);
      toast.success('Đã đánh dấu xóa văn bản.');
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await documentsApi.restore(row._id);
      toast.success('Đã khôi phục văn bản.');
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'documentNumber',
      header: 'Số hiệu văn bản',
      render: (r) => (
        <div>
          <p className="font-mono font-bold text-primary">{r.documentNumber}</p>
          <p className="text-[11px] font-mono text-muted-foreground">{r.code}</p>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Trích yếu nội dung văn bản',
      render: (r) => (
        <div className="max-w-md">
          <p className="font-semibold text-heading line-clamp-2">{r.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {CATEGORY_OPTIONS.find((c) => c.value === r.documentCategory)?.label || r.documentCategory} ·{' '}
            {r.issuingAgency}
          </p>
        </div>
      ),
    },
    {
      key: 'issuingLevel',
      header: 'Cấp ban hành',
      render: (r) => (
        <Badge variant={['bo', 'nha_nuoc'].includes(r.issuingLevel) ? 'indigo' : 'neutral'}>
          {ISSUING_LEVELS.find((l) => l.value === r.issuingLevel)?.label || r.issuingLevel}
        </Badge>
      ),
    },
    {
      key: 'dates',
      header: 'Ban hành / Hiệu lực',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold">{formatDateVN(r.issuedDate)}</p>
          {r.effectiveDate && (
            <p className="text-muted-foreground">HL: {formatDateVN(r.effectiveDate)}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Hiệu lực',
      align: 'center',
      render: (r) => (r.deletedAt ? <Badge variant="danger">Đã xóa</Badge> : <StatusBadge status={r.status} />),
    },
    ...(canWrite
      ? [
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {r.deletedAt ? (
                  isAdmin && (
                    <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestore(r)}>
                      Khôi phục
                    </Button>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(r)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingItem(r)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-3 sm:space-y-4">
      <PageHeader
        code="M10 · F09"
        title={
          isStudent
            ? 'Thông báo, Thể lệ & Biểu mẫu NCKH'
            : isReadOnlyViewer
              ? 'Văn bản, Quy chế & Biểu mẫu KHCN'
              : 'Quản lý Văn bản Khoa học Công nghệ'
        }
        description={
          isStudent
            ? 'Tra cứu thông báo đăng ký đề tài NCKH sinh viên, quy chế giải thưởng, biểu mẫu thuyết minh và văn bản hướng dẫn chính thức.'
            : 'Kho lưu trữ tập trung quy chế, quyết định, thông tư, hướng dẫn nghiệp vụ KHCN 4 cấp (Phòng, Trường, Bộ, Nhà nước) kèm tệp văn bản gốc.'
        }
        actions={
          <>
            <ExcelActionBar
              reportScope="M10"
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        documentsApi.buildExportUrl({
                          keyword: debouncedKw,
                          issuingLevel: levelTab,
                          status: statusFilter,
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm văn bản
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="vhb-chip-scroll">
          {[{ value: '', label: 'Tất cả 4 cấp' }, ...ISSUING_LEVELS].map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => {
                setLevelTab(l.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                levelTab === l.value
                  ? 'bg-primary text-white border-primary'
                  : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        {isAdmin && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(e) => {
                setIncludeDeleted(e.target.checked);
                setPage(1);
              }}
              className="rounded border-border text-primary"
            />
            <span>Hiển thị văn bản đã xóa mềm</span>
          </label>
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo số hiệu (VD: 27/2025/TT-BKHCN), trích yếu nội dung (không dấu) hoặc cơ quan ban hành..."
        hasActiveFilters={Boolean(categoryFilter || statusFilter)}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'issued_desc', label: 'Ngày ban hành: Mới → Cũ' },
          { value: 'issued_asc', label: 'Ngày ban hành: Cũ → Mới' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'code_asc', label: 'Mã văn bản (A → Z)' },
        ]}
        onReset={() => {
          setKeyword('');
          setCategoryFilter('');
          setStatusFilter('');
          setSortBy('issued_desc');
          setPage(1);
        }}
        filters={[
          {
            key: 'category',
            placeholder: 'Tất cả loại VB',
            value: categoryFilter,
            onChange: (v) => {
              setCategoryFilter(v);
              setPage(1);
            },
            options: CATEGORY_OPTIONS,
          },
          {
            key: 'status',
            placeholder: 'Tất cả hiệu lực',
            value: statusFilter,
            onChange: (v) => {
              setStatusFilter(v);
              setPage(1);
            },
            options: STATUS_OPTIONS,
          },
        ]}
      />

      <DataTable
        columns={columns}
        data={listQuery.data?.data || []}
        loading={listQuery.isLoading}
        onRowClick={(row) => setDetailItem(row)}
        onResetFilters={() => {
          setKeyword('');
          setCategoryFilter('');
          setStatusFilter('');
        }}
        pagination={{
          page: listQuery.data?.meta?.page || page,
          limit: listQuery.data?.meta?.limit || limit,
          total: listQuery.data?.meta?.total || 0,
          onPageChange: setPage,
          onLimitChange: (l) => {
            setLimit(l);
            setPage(1);
          },
        }}
      />

      {/* Modal Form F09 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Cập nhật văn bản: ${editingItem.documentNumber}` : 'Thêm mới Văn bản Quản lý KHCN (Form F09)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu văn bản (F09)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Cấp ban hành"
              required
              value={form.issuingLevel}
              onChange={(e) => {
                const lvl = e.target.value;
                setForm((p) => ({ ...p, issuingLevel: lvl }));
                if (!editingItem) suggestCode(lvl);
              }}
              options={ISSUING_LEVELS}
            />
            <Select
              label="Thể loại văn bản"
              value={form.documentCategory}
              onChange={(e) => setForm((p) => ({ ...p, documentCategory: e.target.value }))}
              options={CATEGORY_OPTIONS}
            />
            <Input
              label="Mã lưu trữ nội bộ"
              required
              value={form.code}
              error={fieldErrors.code}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
              rightAddon={
                <button
                  type="button"
                  onClick={() => suggestCode()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft hover:bg-primary/20 text-primary text-[11px] font-semibold"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Gợi ý</span>
                </button>
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Số hiệu văn bản"
              required
              placeholder="VD: 105/QĐ-VHB"
              value={form.documentNumber}
              error={fieldErrors.documentNumber}
              onChange={(e) => setForm((p) => ({ ...p, documentNumber: e.target.value }))}
            />
            <Input
              label="Cơ quan ban hành"
              value={form.issuingAgency}
              onChange={(e) => setForm((p) => ({ ...p, issuingAgency: e.target.value }))}
            />
            <Input
              label="Người ký"
              placeholder="Hiệu trưởng / Bộ trưởng..."
              value={form.signerName}
              onChange={(e) => setForm((p) => ({ ...p, signerName: e.target.value }))}
            />
          </div>

          <Textarea
            label="Trích yếu nội dung văn bản"
            required
            rows={2}
            value={form.title}
            error={fieldErrors.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input
              label="Ngày ban hành"
              type="date"
              required
              value={form.issuedDate}
              error={fieldErrors.issuedDate}
              onChange={(e) => setForm((p) => ({ ...p, issuedDate: e.target.value }))}
            />
            <Input
              label="Ngày hiệu lực"
              type="date"
              value={form.effectiveDate}
              onChange={(e) => setForm((p) => ({ ...p, effectiveDate: e.target.value }))}
            />
            <Input
              label="Ngày hết hiệu lực"
              type="date"
              value={form.expirationDate}
              error={fieldErrors.expirationDate}
              onChange={(e) => setForm((p) => ({ ...p, expirationDate: e.target.value }))}
            />
            <Select
              label="Trạng thái hiệu lực"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={STATUS_OPTIONS}
            />
          </div>

          <Input
            label="Ghi chú sửa đổi / thay thế (nếu có)"
            value={form.replacedByNote}
            onChange={(e) => setForm((p) => ({ ...p, replacedByNote: e.target.value }))}
            placeholder="VD: Thay thế Quyết định số 12/QĐ-VHB năm 2024..."
          />

          <FormEvidenceSection
            refModule="M10"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Tệp văn bản gốc PDF / DOCX có dấu đỏ đính kèm (UC08)"
          />
        </form>
      </Modal>

      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.documentNumber} – Chi tiết Văn bản` : 'Chi tiết'}
        subtitle={ISSUING_LEVELS.find((l) => l.value === detailItem?.issuingLevel)?.label}
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            <div>
              <StatusBadge status={detailItem.status} />
              <h3 className="text-sm font-bold text-heading mt-2 leading-relaxed">{detailItem.title}</h3>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/60">
              <div>
                <span className="text-muted-foreground">Số hiệu:</span>{' '}
                <strong className="font-mono">{detailItem.documentNumber}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Mã lưu trữ:</span>{' '}
                <strong className="font-mono">{detailItem.code}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Cơ quan ban hành:</span>{' '}
                <strong>{detailItem.issuingAgency}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Người ký:</span>{' '}
                <strong>{detailItem.signerName || '—'}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Ngày ban hành:</span>{' '}
                <strong>{formatDateVN(detailItem.issuedDate)}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Ngày hiệu lực:</span>{' '}
                <strong>{formatDateVN(detailItem.effectiveDate)}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-heading uppercase">Tệp toàn văn PDF / DOCX đính kèm (UC08)</h4>
              <EvidenceManager
                refModule="M10"
                refId={detailItem._id}
                canEdit={canWrite && !detailItem.deletedAt}
              />
            </div>
          </div>
        )}
      </Drawer>

      <ExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Nhập danh mục Văn bản KHCN từ Excel (UC09)"
        templateEndpoint="/documents/excel/template"
        previewEndpoint="/documents/excel/preview"
        importEndpoint="/documents/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['documents'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm văn bản KHCN"
        description={`Đánh dấu xóa văn bản "${deletingItem?.documentNumber}"?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
