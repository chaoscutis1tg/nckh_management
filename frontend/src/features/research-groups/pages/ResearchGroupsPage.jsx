import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles, UsersRound } from 'lucide-react';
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
  PersonSnapshotPicker,
  SearchFilterBar,
  Select,
  StatusBadge,
  Textarea,
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { uploadPendingEvidenceFiles } from '../../../lib/evidenceUpload.js';
import { formatDateVN, formatPersonWithDegree } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { researchGroupsApi } from '../api/researchGroups.api.js';

const GROUP_TYPES = [
  { value: 'nhom_tiem_nang', label: 'Nhóm nghiên cứu tiềm năng' },
  { value: 'nhom_manh', label: 'Nhóm nghiên cứu mạnh' },
];

const STATUS_OPTIONS = [
  { value: 'dang_hoat_dong', label: 'Đang hoạt động' },
  { value: 'tam_dung', label: 'Tạm dừng' },
  { value: 'ngung_hoat_dong', label: 'Ngừng hoạt động' },
];

const GROUP_MEMBER_ROLES = [
  { value: 'truong_nhom', label: 'Trưởng nhóm nghiên cứu' },
  { value: 'thu_ky_nhom', label: 'Thư ký khoa học' },
  { value: 'thanh_vien_chu_chot', label: 'Thành viên chủ chốt' },
  { value: 'thanh_vien', label: 'Thành viên' },
];

const emptyGroupForm = () => ({
  code: '',
  name: '',
  groupType: 'nhom_tiem_nang',
  unitId: '',
  establishedYear: String(new Date().getFullYear()),
  decisionNumber: '',
  decisionDate: '',
  members: [],
  researchDirections: '',
  fiveYearPlan: '',
  keyOutputsNote: '',
  status: 'dang_hoat_dong',
});

export default function ResearchGroupsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  const [typeTab, setTypeTab] = useUrlState('type', '');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [statusFilter, setStatusFilter] = useUrlState('status', '');
  const [contributorGroup, setContributorGroup] = useUrlState('actor', '');
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [sortBy, setSortBy] = useUrlState('sort', 'year_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyGroupForm);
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

  const listQuery = useQuery({
    queryKey: [
      'research-groups',
      {
        page,
        limit,
        keyword: debouncedKw,
        groupType: typeTab,
        unitId: unitFilter,
        status: statusFilter,
        contributorGroup,
        viewScope: isLecturer ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    queryFn: () =>
      researchGroupsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        groupType: typeTab || undefined,
        unitId: unitFilter || undefined,
        status: statusFilter || undefined,
        contributorGroup: contributorGroup || undefined,
        viewScope: isLecturer && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));

  const suggestCode = async (uId = form.unitId) => {
    try {
      const u = units.find((x) => x._id === uId);
      const res = await researchGroupsApi.suggestCode({ unitCode: u?.code || '' });
      if (res?.data?.code) setForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = emptyGroupForm();
    if (typeTab) next.groupType = typeTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode('');
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    setForm({
      code: row.code || '',
      name: row.name || '',
      groupType: row.groupType || 'nhom_tiem_nang',
      unitId: row.unitId?._id || row.unitId || '',
      establishedYear: String(row.establishedYear || new Date().getFullYear()),
      decisionNumber: row.decisionNumber || '',
      decisionDate: row.decisionDate ? String(row.decisionDate).slice(0, 10) : '',
      members: row.members || [],
      researchDirections: row.researchDirections || '',
      fiveYearPlan: row.fiveYearPlan || '',
      keyOutputsNote: row.keyOutputsNote || '',
      status: row.status || 'dang_hoat_dong',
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
        establishedYear: Number(form.establishedYear),
      };

      const res = editingItem
        ? await researchGroupsApi.update(editingItem._id, {
            ...payload,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await researchGroupsApi.create(payload);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M09', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['research-groups'] });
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
      await researchGroupsApi.softDelete(deletingItem._id);
      toast.success('Đã đánh dấu xóa nhóm nghiên cứu.');
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['research-groups'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await researchGroupsApi.restore(row._id);
      toast.success('Đã khôi phục nhóm nghiên cứu.');
      queryClient.invalidateQueries({ queryKey: ['research-groups'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'code',
      header: 'Mã nhóm',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Tên Nhóm Nghiên cứu & Trưởng nhóm',
      render: (r) => {
        const leader = (r.members || []).find((m) => m.role === 'truong_nhom');
        return (
          <div className="max-w-md">
            <p className="font-semibold text-heading line-clamp-2">{r.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Trưởng nhóm: <strong>{leader ? formatPersonWithDegree(leader.academicDegree, leader.fullName) : '—'}</strong>
              {r.unitId?.name ? ` · ${r.unitId.name}` : ''}
            </p>
          </div>
        );
      },
    },
    {
      key: 'groupType',
      header: 'Phân loại',
      render: (r) => (
        <Badge variant={r.groupType === 'nhom_manh' ? 'indigo' : 'neutral'}>
          {GROUP_TYPES.find((t) => t.value === r.groupType)?.label || r.groupType}
        </Badge>
      ),
    },
    {
      key: 'members',
      header: 'Quy mô / Năm TL',
      align: 'center',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold inline-flex items-center gap-1">
            <UsersRound className="w-3.5 h-3.5 text-primary" />
            <span>{(r.members || []).length} TV</span>
          </p>
          <p className="text-muted-foreground font-mono">Năm {r.establishedYear}</p>
        </div>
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
        code="M09 · F08"
        title={
          isLecturer
            ? 'Nhóm Nghiên cứu của tôi'
            : isFacultyLeader
              ? `Nhóm Nghiên cứu – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Nhóm Nghiên cứu'
        }
        description="Quản lý Nhóm nghiên cứu tiềm năng và Nhóm nghiên cứu mạnh, đội ngũ thành viên nòng cốt, hướng nghiên cứu chủ đạo và kế hoạch phát triển 3–5 năm."
        actions={
          <>
            <ExcelActionBar
              reportScope="M09"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        researchGroupsApi.buildExportUrl({
                          keyword: debouncedKw,
                          groupType: typeTab,
                          unitId: canFilterByUnit ? unitFilter : user?.unit?._id || '',
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm nhóm nghiên cứu
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="vhb-chip-scroll">
          {[{ value: '', label: 'Tất cả nhóm' }, ...GROUP_TYPES].map((t) => (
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
            <span>Hiển thị nhóm đã xóa mềm</span>
          </label>
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo mã, tên nhóm, tên trưởng nhóm (không dấu) hoặc hướng nghiên cứu..."
        hasActiveFilters={Boolean(
          unitFilter || statusFilter || contributorGroup || (isLecturer && viewScope === 'mine')
        )}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'year_desc', label: 'Năm thành lập: Mới → Cũ' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'code_asc', label: 'Mã nhóm (A → Z)' },
          { value: 'title_asc', label: 'Tên nhóm (A → Z)' },
        ]}
        onReset={() => {
          setKeyword('');
          setUnitFilter('');
          setStatusFilter('');
          setContributorGroup('');
          setViewScope('faculty');
          setSortBy('year_desc');
          setPage(1);
        }}
        filters={[
          {
            key: 'contributorGroup',
            label: 'Thành phần nhóm',
            placeholder: isFacultyLeader || isLecturer ? 'Tất cả nhóm Khoa' : 'Tất cả thành phần',
            value: contributorGroup,
            onChange: (v) => {
              setContributorGroup(v);
              setPage(1);
            },
            options: [
              { value: 'lecturer', label: 'Nhóm Giảng viên chủ trì' },
              { value: 'student', label: 'Có Sinh viên tham gia' },
            ],
          },
          ...(isLecturer
            ? [
                {
                  key: 'viewScope',
                  label: 'Phạm vi hiển thị',
                  placeholder: 'Tất cả nhóm Khoa',
                  value: viewScope === 'mine' ? 'mine' : '',
                  onChange: (v) => {
                    setViewScope(v || 'faculty');
                    setPage(1);
                  },
                  options: [{ value: 'mine', label: 'Nhóm tôi là thành viên' }],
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

      {/* Modal Form F08 */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Cập nhật nhóm: ${editingItem.code}` : 'Thành lập Nhóm Nghiên cứu mới (Form F08)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu nhóm nghiên cứu (F08)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Phân loại nhóm"
              required
              value={form.groupType}
              onChange={(e) => setForm((p) => ({ ...p, groupType: e.target.value }))}
              options={GROUP_TYPES}
            />
            <Input
              label="Mã nhóm nghiên cứu"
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
              label="Đơn vị chủ trì"
              placeholder="-- Chọn Khoa / Viện --"
              value={form.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setForm((p) => ({ ...p, unitId: uId }));
                if (!editingItem) suggestCode(uId);
              }}
              options={unitOptions}
            />
            <Select
              label="Trạng thái hoạt động"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
              options={STATUS_OPTIONS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Tên Nhóm Nghiên cứu"
                required
                value={form.name}
                error={fieldErrors.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <Input
              label="Số Quyết định công nhận"
              placeholder="VD: 88/QĐ-VHB"
              value={form.decisionNumber}
              onChange={(e) => setForm((p) => ({ ...p, decisionNumber: e.target.value }))}
            />
            <Input
              label="Ngày Quyết định"
              type="date"
              value={form.decisionDate}
              onChange={(e) => setForm((p) => ({ ...p, decisionDate: e.target.value }))}
            />
          </div>

          <PersonSnapshotPicker
            label="Đội ngũ thành viên nhóm (Bắt buộc đúng 01 Trưởng nhóm)"
            items={form.members}
            onChange={(members) => setForm((p) => ({ ...p, members }))}
            roleOptions={GROUP_MEMBER_ROLES}
            defaultRole="truong_nhom"
            error={fieldErrors.members}
          />

          <Textarea
            label="Hướng nghiên cứu chủ đạo"
            required
            rows={2}
            value={form.researchDirections}
            error={fieldErrors.researchDirections}
            onChange={(e) => setForm((p) => ({ ...p, researchDirections: e.target.value }))}
            placeholder="Nêu các định hướng nghiên cứu mũi nhọn của nhóm..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Textarea
              label="Kế hoạch phát triển & Chỉ tiêu sản phẩm 3–5 năm (F08)"
              rows={3}
              value={form.fiveYearPlan}
              onChange={(e) => setForm((p) => ({ ...p, fiveYearPlan: e.target.value }))}
              placeholder="Mục tiêu đề tài, công bố quốc tế, sách giáo trình và đào tạo trong 3–5 năm..."
            />
            <Textarea
              label="Đề tài / Công bố / Sản phẩm tiêu biểu đã đạt được"
              rows={3}
              value={form.keyOutputsNote}
              onChange={(e) => setForm((p) => ({ ...p, keyOutputsNote: e.target.value }))}
            />
          </div>

          <FormEvidenceSection
            refModule="M09"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Quyết định thành lập nhóm & Đề án hoạt động 3–5 năm (UC08)"
          />
        </form>
      </Modal>

      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.code} – Nhóm Nghiên cứu` : 'Chi tiết'}
        subtitle={GROUP_TYPES.find((t) => t.value === detailItem?.groupType)?.label}
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            <div>
              <StatusBadge status={detailItem.status} />
              <h3 className="text-sm font-bold text-heading mt-2">{detailItem.name}</h3>
            </div>

            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/60">
              <div>
                <span className="text-muted-foreground">Đơn vị chủ trì:</span>{' '}
                <strong>{detailItem.unitId?.name || '—'}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Quyết định TL:</span>{' '}
                <strong>
                  {detailItem.decisionNumber || '—'}{' '}
                  {detailItem.decisionDate ? `(${formatDateVN(detailItem.decisionDate)})` : ''}
                </strong>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-heading uppercase">Hướng nghiên cứu chủ đạo</p>
              <p className="p-3 rounded-xl border border-border bg-card leading-relaxed">
                {detailItem.researchDirections}
              </p>
            </div>

            {detailItem.fiveYearPlan && (
              <div className="space-y-2">
                <p className="font-bold text-heading uppercase">Kế hoạch 3–5 năm</p>
                <p className="p-3 rounded-xl border border-border bg-card leading-relaxed">
                  {detailItem.fiveYearPlan}
                </p>
              </div>
            )}

            <div>
              <h4 className="font-bold text-heading uppercase mb-2">Danh sách thành viên ({(detailItem.members || []).length})</h4>
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {(detailItem.members || []).map((m, i) => (
                  <li key={i} className="px-3 py-2 flex items-center justify-between">
                    <span className="font-semibold">
                      {[m.academicDegree, m.fullName].filter(Boolean).join(' ')}
                    </span>
                    <Badge variant={m.role === 'truong_nhom' ? 'indigo' : 'neutral'}>
                      {GROUP_MEMBER_ROLES.find((r) => r.value === m.role)?.label || m.role}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-heading uppercase">Quyết định &amp; Hồ sơ minh chứng (UC08)</h4>
              <EvidenceManager
                refModule="M09"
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
        title="Nhập danh sách Nhóm Nghiên cứu từ Excel (UC09)"
        templateEndpoint="/research-groups/excel/template"
        previewEndpoint="/research-groups/excel/preview"
        importEndpoint="/research-groups/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['research-groups'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm Nhóm nghiên cứu"
        description={`Đánh dấu xóa nhóm "${deletingItem?.name}" (${deletingItem?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
