import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  CouncilEvaluationSection,
  CurrencyInput,
  DataTable,
  Drawer,
  EvidenceManager,
  ExcelActionBar,
  ExcelImportModal,
  FormEvidenceSection,
  Input,
  Modal,
  PageHeader,
  PersonSnapshotPicker,
  SearchFilterBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { uploadPendingEvidenceFiles } from '../../../lib/evidenceUpload.js';
import { formatCurrencyVND } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { teachingMaterialsApi } from '../api/teachingMaterials.api.js';

const TYPE_TABS = [
  { value: '', label: 'Tất cả học liệu & sách' },
  { value: 'giao_trinh', label: 'Giáo trình' },
  { value: 'bai_giang', label: 'Bài giảng' },
  { value: 'chuyen_khao', label: 'Sách chuyên khảo' },
  { value: 'tham_khao', label: 'Sách tham khảo' },
  { value: 'hoc_lieu_so', label: 'Học liệu số / E-Learning' },
  { value: 'de_cuong_hoc_phan', label: 'Tài liệu đào tạo / Đề cương HP' },
];

const TYPE_LABELS = {
  giao_trinh: 'Giáo trình',
  bai_giang: 'Bài giảng',
  chuyen_khao: 'Sách chuyên khảo',
  tham_khao: 'Sách tham khảo',
  hoc_lieu_so: 'Học liệu số / E-Learning',
  de_cuong_hoc_phan: 'Tài liệu đào tạo / Đề cương HP',
};

const STATUS_OPTIONS = [
  { value: 'dang_bien_soan', label: 'Đang biên soạn' },
  { value: 'cho_nghiem_thu', label: 'Chờ nghiệm thu' },
  { value: 'da_nghiem_thu', label: 'Đã nghiệm thu' },
  { value: 'da_xuat_ban', label: 'Đã xuất bản' },
  { value: 'tam_dung', label: 'Tạm dừng' },
];

const EDITOR_ROLES = [
  { value: 'chu_bien', label: 'Chủ biên' },
  { value: 'dong_chu_bien', label: 'Đồng chủ biên' },
  { value: 'thanh_vien', label: 'Thành viên biên soạn' },
];

const emptyMaterialForm = () => ({
  materialType: 'giao_trinh',
  code: '',
  title: '',
  unitId: '',
  members: [],
  publishYear: String(new Date().getFullYear()),
  startDate: '',
  endDate: '',
  pageCount: '0',
  budget: '',
  status: 'dang_bien_soan',
  language: 'tieng_viet',
  editionType: 'lan_dau',
  courseCode: '',
  courseName: '',
  credits: '',
  majorName: '',
  managingFaculty: '',
  councilEvaluation: {
    decisionNumber: '',
    decisionDate: '',
    members: [],
    averageScore: '',
    gradeCode: '',
    gradeLabel: '',
  },
  isbn: '',
  publisher: '',
  editionNumber: '1',
  formatType: 'ban_giay',
  field: 'Khoa học kỹ thuật và công nghệ',
  appliedSpecialty: '',
  summary: '',
});

export default function TeachingMaterialsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const canViewBudget = useAuthStore((s) => s.canViewBudget());
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  const [typeTab, setTypeTab] = useUrlState('type', '');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [statusFilter, setStatusFilter] = useUrlState('status', '');
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [sortBy, setSortBy] = useUrlState('sort', 'year_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyMaterialForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const fieldsQuery = useQuery({
    queryKey: ['catalogs', 'linh_vuc'],
    queryFn: () => catalogsApi.listItems({ all: 'true', type: 'linh_vuc', activeOnly: 'true' }),
  });

  const listQuery = useQuery({
    queryKey: [
      'teaching-materials',
      {
        page,
        limit,
        keyword: debouncedKw,
        materialType: typeTab,
        unitId: unitFilter,
        status: statusFilter,
        viewScope: isLecturer ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    queryFn: () =>
      teachingMaterialsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        materialType: typeTab || undefined,
        unitId: unitFilter || undefined,
        status: statusFilter || undefined,
        viewScope: isLecturer && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));
  const fieldOptions = (fieldsQuery.data?.data || []).map((f) => ({ value: f.name, label: f.name }));

  const isCourseMaterial = [
    'giao_trinh',
    'bai_giang',
    'hoc_lieu_so',
    'de_cuong_hoc_phan',
  ].includes(form.materialType);

  const suggestCode = async (mType = form.materialType, uId = form.unitId) => {
    try {
      const u = units.find((x) => x._id === uId);
      const res = await teachingMaterialsApi.suggestCode({
        materialType: mType,
        unitCode: u?.code || '',
      });
      if (res?.data?.code) setForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = emptyMaterialForm();
    if (typeTab) next.materialType = typeTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode(next.materialType, '');
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    setForm({
      materialType: row.materialType || 'giao_trinh',
      code: row.code || '',
      title: row.title || '',
      unitId: row.unitId?._id || row.unitId || '',
      members: row.members || [],
      publishYear: String(row.publishYear || new Date().getFullYear()),
      startDate: row.startDate ? String(row.startDate).slice(0, 10) : '',
      endDate: row.endDate ? String(row.endDate).slice(0, 10) : '',
      pageCount: String(row.pageCount ?? 0),
      budget: row.budget ? String(row.budget) : '',
      status: row.status || 'dang_bien_soan',
      language: row.language || 'tieng_viet',
      editionType: row.editionType || 'lan_dau',
      courseCode: row.courseCode || '',
      courseName: row.courseName || '',
      credits: row.credits !== null && row.credits !== undefined ? String(row.credits) : '',
      majorName: row.majorName || '',
      managingFaculty: row.managingFaculty || '',
      councilEvaluation: row.councilEvaluation || {},
      isbn: row.isbn || '',
      publisher: row.publisher || '',
      editionNumber: String(row.editionNumber ?? 1),
      formatType: row.formatType || 'ban_giay',
      field: row.field || '',
      appliedSpecialty: row.appliedSpecialty || '',
      summary: row.summary || '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        ...form,
        unitId: form.unitId || null,
        publishYear: Number(form.publishYear),
        pageCount: Number(form.pageCount || 0),
        budget: Number(form.budget || 0),
        credits: form.credits === '' ? null : Number(form.credits),
        editionNumber: Number(form.editionNumber || 1),
      };

      const res = editingItem
        ? await teachingMaterialsApi.update(editingItem._id, {
            ...payload,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await teachingMaterialsApi.create(payload);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M07', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['teaching-materials'] });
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
      await teachingMaterialsApi.softDelete(deletingItem._id);
      toast.success('Đã đánh dấu xóa tài liệu giảng dạy.');
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['teaching-materials'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await teachingMaterialsApi.restore(row._id);
      toast.success('Đã khôi phục tài liệu giảng dạy.');
      queryClient.invalidateQueries({ queryKey: ['teaching-materials'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'code',
      header: 'Mã tài liệu',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'title',
      header: 'Tên Giáo trình / Bài giảng / Sách',
      render: (r) => {
        const chief = (r.members || []).find((m) => m.role === 'chu_bien') || r.members?.[0];
        return (
          <div className="max-w-md">
            <p className="font-semibold text-heading line-clamp-2">{r.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Chủ biên: <strong>{chief?.fullName || '—'}</strong>
              {r.unitId?.name ? ` · ${r.unitId.name}` : ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'type',
      header: 'Phân loại & Chi tiết',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <Badge variant={['giao_trinh', 'bai_giang'].includes(r.materialType) ? 'indigo' : 'neutral'}>
            {TYPE_LABELS[r.materialType] || r.materialType}
          </Badge>
          {r.courseCode ? (
            <p className="text-muted-foreground">
              HP: <strong>{r.courseCode}</strong> {r.credits ? `(${r.credits} TC)` : ''}
            </p>
          ) : r.isbn ? (
            <p className="text-muted-foreground font-mono">ISBN: {r.isbn}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'publishYear',
      header: 'Năm / Số trang',
      align: 'center',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-bold">{r.publishYear}</p>
          {r.pageCount > 0 && <p className="text-muted-foreground">{r.pageCount} trang</p>}
        </div>
      ),
    },
    {
      key: 'grade',
      header: 'Nghiệm thu HĐ',
      align: 'center',
      render: (r) =>
        r.councilEvaluation?.gradeLabel ? (
          <Badge variant="success">{r.councilEvaluation.gradeLabel}</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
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
        code="M07 · F04"
        title={
          isLecturer
            ? 'Giáo trình, Bài giảng & Sách của tôi'
            : isFacultyLeader
              ? `Giáo trình & Học liệu – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Tài liệu Giảng dạy'
        }
        description="Quản lý Giáo trình, Bài giảng (áp dụng thang điểm Hội đồng nghiệm thu riêng Mục 7), Sách chuyên khảo và Sách tham khảo."
        actions={
          <>
            <ExcelActionBar
              reportScope="M07"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        teachingMaterialsApi.buildExportUrl({
                          keyword: debouncedKw,
                          materialType: typeTab,
                          unitId: canFilterByUnit ? unitFilter : user?.unit?._id || '',
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm tài liệu
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="vhb-chip-scroll">
          {TYPE_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setTypeTab(t.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                typeTab === t.value
                  ? 'bg-primary text-white border-primary'
                  : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
              }`}
            >
              {t.label}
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
            <span>Hiển thị tài liệu đã xóa mềm</span>
          </label>
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo mã, tên giáo trình/sách, tên chủ biên (không dấu), mã học phần hoặc ISBN..."
        hasActiveFilters={Boolean(
          unitFilter || statusFilter || (isLecturer && viewScope === 'mine')
        )}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'year_desc', label: 'Năm xuất bản: Mới → Cũ' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'code_asc', label: 'Mã tài liệu (A → Z)' },
          { value: 'title_asc', label: 'Tên tài liệu (A → Z)' },
        ]}
        onReset={() => {
          setKeyword('');
          setUnitFilter('');
          setStatusFilter('');
          setViewScope('faculty');
          setSortBy('year_desc');
          setPage(1);
        }}
        filters={[
          ...(isLecturer
            ? [
                {
                  key: 'viewScope',
                  label: 'Phạm vi hiển thị',
                  placeholder: 'Tất cả học liệu Khoa',
                  value: viewScope === 'mine' ? 'mine' : '',
                  onChange: (v) => {
                    setViewScope(v || 'faculty');
                    setPage(1);
                  },
                  options: [{ value: 'mine', label: 'Học liệu tôi biên soạn' }],
                },
              ]
            : []),
          ...(canFilterByUnit
            ? [
                {
                  key: 'unit',
                  placeholder: 'Tất cả đơn vị',
                  value: unitFilter,
                  onChange: (v) => {
                    setUnitFilter(v);
                    setPage(1);
                  },
                  options: unitOptions,
                },
              ]
            : []),
          {
            key: 'status',
            placeholder: 'Tất cả trạng thái',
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
          setUnitFilter('');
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

      {/* Modal Form F04 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Cập nhật tài liệu: ${editingItem.code}` : 'Thêm mới Tài liệu Giảng dạy (Form F04)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu tài liệu (F04)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Loại tài liệu"
              required
              value={form.materialType}
              onChange={(e) => {
                const mt = e.target.value;
                setForm((p) => ({ ...p, materialType: mt }));
                if (!editingItem) suggestCode(mt, form.unitId);
              }}
              options={TYPE_TABS.filter((x) => x.value !== '')}
            />
            <Input
              label="Mã tài liệu"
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
            <Select
              label="Đơn vị biên soạn"
              placeholder="-- Chọn Khoa / Viện --"
              value={form.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setForm((p) => ({ ...p, unitId: uId }));
                if (!editingItem) suggestCode(form.materialType, uId);
              }}
              options={unitOptions}
            />
            <Select
              label="Trạng thái"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={STATUS_OPTIONS}
            />
          </div>

          <Input
            label="Tên tài liệu giảng dạy"
            required
            value={form.title}
            error={fieldErrors.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Nhập tên chính thức của Giáo trình / Bài giảng / Sách..."
          />

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Input
              label="Năm biên soạn / XB"
              type="number"
              required
              value={form.publishYear}
              onChange={(e) => setForm((p) => ({ ...p, publishYear: e.target.value }))}
            />
            <Input
              label="Số trang"
              type="number"
              min="0"
              value={form.pageCount}
              onChange={(e) => setForm((p) => ({ ...p, pageCount: e.target.value }))}
            />
            <CurrencyInput
              label="Kinh phí biên soạn"
              value={form.budget}
              onValueChange={(val) => setForm((p) => ({ ...p, budget: val }))}
              error={fieldErrors.budget}
            />
            <Input
              label="Từ ngày"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((p) => ({ ...p, startDate: e.target.value }))}
            />
            <Input
              label="Đến ngày"
              type="date"
              value={form.endDate}
              error={fieldErrors.endDate}
              onChange={(e) => setForm((p) => ({ ...p, endDate: e.target.value }))}
            />
          </div>

          {/* Nhóm biên soạn */}
          <PersonSnapshotPicker
            label="Hội đồng / Nhóm biên soạn (Cần ít nhất 01 Chủ biên)"
            items={form.members}
            onChange={(members) => setForm((p) => ({ ...p, members }))}
            roleOptions={EDITOR_ROLES}
            defaultRole="chu_bien"
            error={fieldErrors.members}
          />

          {isCourseMaterial ? (
            <>
              <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Thông tin Học phần – Dành cho Giáo trình &amp; Bài giảng (Form F04)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Input
                    label="Mã học phần"
                    placeholder="VD: IT2045"
                    value={form.courseCode}
                    onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Tên học phần"
                      placeholder="Nhập tên học phần giảng dạy..."
                      value={form.courseName}
                      onChange={(e) => setForm((p) => ({ ...p, courseName: e.target.value }))}
                    />
                  </div>
                  <Input
                    label="Số tín chỉ"
                    type="number"
                    min="0"
                    step="0.5"
                    value={form.credits}
                    onChange={(e) => setForm((p) => ({ ...p, credits: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <Select
                    label="Ngôn ngữ biên soạn"
                    value={form.language}
                    onChange={(e) => setForm((p) => ({ ...p, language: e.target.value }))}
                    options={[
                      { value: 'tieng_viet', label: 'Tiếng Việt' },
                      { value: 'tieng_anh', label: 'Tiếng Anh' },
                      { value: 'song_ngu', label: 'Song ngữ' },
                      { value: 'khac', label: 'Ngôn ngữ khác' },
                    ]}
                  />
                  <Select
                    label="Hình thức biên soạn"
                    value={form.editionType}
                    onChange={(e) => setForm((p) => ({ ...p, editionType: e.target.value }))}
                    options={[
                      { value: 'lan_dau', label: 'Biên soạn lần đầu' },
                      { value: 'tai_ban', label: 'Tái bản có chỉnh sửa' },
                    ]}
                  />
                  <Input
                    label="Ngành đào tạo"
                    value={form.majorName}
                    onChange={(e) => setForm((p) => ({ ...p, majorName: e.target.value }))}
                  />
                  <Input
                    label="Khoa phụ trách"
                    value={form.managingFaculty}
                    onChange={(e) => setForm((p) => ({ ...p, managingFaculty: e.target.value }))}
                  />
                </div>
              </div>

              {/* Hội đồng nghiệm thu áp dụng thang điểm riêng teaching_material (Mục 7) */}
              <CouncilEvaluationSection
                category="teaching_material"
                value={form.councilEvaluation}
                onChange={(councilEvaluation) => setForm((p) => ({ ...p, councilEvaluation }))}
                recordMembers={form.members}
              />
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Thông tin Xuất bản – Dành cho Sách Chuyên khảo &amp; Tham khảo (Form F04)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <Input
                  label="Mã số ISBN"
                  placeholder="978-604-..."
                  value={form.isbn}
                  onChange={(e) => setForm((p) => ({ ...p, isbn: e.target.value }))}
                />
                <Input
                  label="Nhà xuất bản"
                  value={form.publisher}
                  onChange={(e) => setForm((p) => ({ ...p, publisher: e.target.value }))}
                />
                <Input
                  label="Lần xuất bản"
                  type="number"
                  min="1"
                  value={form.editionNumber}
                  onChange={(e) => setForm((p) => ({ ...p, editionNumber: e.target.value }))}
                />
                <Select
                  label="Định dạng phát hành"
                  value={form.formatType}
                  onChange={(e) => setForm((p) => ({ ...p, formatType: e.target.value }))}
                  options={[
                    { value: 'ban_giay', label: 'Bản giấy (In ấn)' },
                    { value: 'ban_so', label: 'Bản số (E-book)' },
                    { value: 'ca_hai', label: 'Cả bản giấy & bản số' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Lĩnh vực KHCN"
                  value={form.field}
                  onChange={(e) => setForm((p) => ({ ...p, field: e.target.value }))}
                  options={
                    fieldOptions.length
                      ? fieldOptions
                      : [{ value: 'Khoa học kỹ thuật và công nghệ', label: 'Khoa học kỹ thuật và công nghệ' }]
                  }
                />
                <Input
                  label="Chuyên ngành sử dụng"
                  value={form.appliedSpecialty}
                  onChange={(e) => setForm((p) => ({ ...p, appliedSpecialty: e.target.value }))}
                />
              </div>

              <Textarea
                label="Tóm tắt nội dung sách"
                rows={2}
                value={form.summary}
                onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              />
            </div>
          )}

          <FormEvidenceSection
            refModule="M07"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Bản thảo Giáo trình/Sách, Quyết định nghiệm thu & Bìa ISBN (UC08)"
          />
        </form>
      </Modal>

      {/* Drawer xem chi tiết & Minh chứng UC08 */}
      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.code} – ${TYPE_LABELS[detailItem.materialType]}` : 'Chi tiết'}
        subtitle={`Năm ${detailItem?.publishYear || ''}`}
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            <div>
              <StatusBadge status={detailItem.status} />
              <h3 className="text-sm font-bold text-heading mt-2">{detailItem.title}</h3>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/60">
              <div>
                <span className="text-muted-foreground">Đơn vị biên soạn:</span>{' '}
                <strong>{detailItem.unitId?.name || '—'}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Số trang{canViewBudget ? ' / Kinh phí' : ''}:</span>{' '}
                <strong>
                  {detailItem.pageCount} trang
                  {canViewBudget ? ` · ${formatCurrencyVND(detailItem.budget)}` : ''}
                </strong>
              </div>
              {detailItem.courseCode && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Học phần:</span>{' '}
                  <strong>
                    {detailItem.courseCode} – {detailItem.courseName} ({detailItem.credits} tín chỉ)
                  </strong>
                </div>
              )}
              {detailItem.isbn && (
                <div className="col-span-2">
                  <span className="text-muted-foreground">Xuất bản:</span>{' '}
                  <strong>
                    ISBN {detailItem.isbn} · {detailItem.publisher}
                  </strong>
                </div>
              )}
            </div>

            {detailItem.councilEvaluation?.gradeLabel && (
              <div className="p-3.5 rounded-xl bg-accent-soft border border-border font-bold text-primary">
                Hội đồng nghiệm thu ({detailItem.councilEvaluation.decisionNumber || 'QĐ'}):{' '}
                {detailItem.councilEvaluation.averageScore} điểm → {detailItem.councilEvaluation.gradeLabel}
              </div>
            )}

            <div>
              <h4 className="font-bold text-heading uppercase mb-2">Nhóm biên soạn</h4>
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {(detailItem.members || []).map((m, i) => (
                  <li key={i} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-semibold">{m.fullName}</span>
                    <Badge variant={m.role === 'chu_bien' ? 'indigo' : 'neutral'}>
                      {EDITOR_ROLES.find((r) => r.value === m.role)?.label || m.role}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-heading uppercase">Tệp bản thảo / Quyết định / Minh chứng (UC08)</h4>
              <EvidenceManager
                refModule="M07"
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
        title="Nhập danh sách Tài liệu Giảng dạy từ Excel (UC09)"
        templateEndpoint="/teaching-materials/excel/template"
        previewEndpoint="/teaching-materials/excel/preview"
        importEndpoint="/teaching-materials/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['teaching-materials'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm tài liệu giảng dạy"
        description={`Đánh dấu xóa "${deletingItem?.title}" (${deletingItem?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
