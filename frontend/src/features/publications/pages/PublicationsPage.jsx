import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles, ExternalLink, Search } from 'lucide-react';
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
} from '../../../components/index.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import { uploadPendingEvidenceFiles } from '../../../lib/evidenceUpload.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { publicationsApi } from '../api/publications.api.js';

const AUTHOR_ROLE_OPTIONS = [
  { value: 'tac_gia_chinh', label: 'Tác giả chính' },
  { value: 'tac_gia_lien_he', label: 'Tác giả liên hệ' },
  { value: 'dong_tac_gia', label: 'Đồng tác giả' },
];

const JOURNAL_CLASS_OPTIONS = [
  { value: 'hdcdgs', label: 'Tạp chí HĐCDGS' },
  { value: 'tt27_2025', label: 'TT27/2025/TT-BKHCN' },
  { value: 'quoc_te_thuong', label: 'Quốc tế thường' },
  { value: 'scopus_q1', label: 'Scopus Q1' },
  { value: 'scopus_q2', label: 'Scopus Q2' },
  { value: 'scopus_q3', label: 'Scopus Q3' },
  { value: 'scopus_q4', label: 'Scopus Q4' },
  { value: 'wos_scie', label: 'WoS SCIE' },
  { value: 'wos_ssci', label: 'WoS SSCI' },
  { value: 'wos_ahci', label: 'WoS AHCI' },
  { value: 'wos_esci', label: 'WoS ESCI' },
];

const PROCEEDING_LEVEL_OPTIONS = [
  { value: 'cap_khoa', label: 'Hội thảo cấp Khoa' },
  { value: 'cap_truong', label: 'Hội thảo cấp Trường' },
  { value: 'quoc_gia_khong_isbn', label: 'Hội thảo Quốc gia (không ISBN)' },
  { value: 'quoc_gia_co_isbn', label: 'Kỷ yếu Quốc gia có ISBN' },
  { value: 'quoc_te_khong_isbn', label: 'Hội thảo Quốc tế (không ISBN)' },
  { value: 'quoc_te_co_isbn', label: 'Kỷ yếu Quốc tế có ISBN' },
];

const emptyPubForm = () => ({
  publicationType: 'journal',
  code: '',
  title: '',
  authors: [],
  publishYear: String(new Date().getFullYear()),
  unitId: '',
  doi: '',
  url: '',
  fundingSource: '',
  journalName: '',
  issn: '',
  volume: '',
  issue: '',
  pages: '',
  acceptedDate: '',
  publishedDate: '',
  hdcdgsScore: '',
  journalClassifications: [],
  conferenceName: '',
  isbn: '',
  proceedingLevel: 'quoc_gia_co_isbn',
  hasIsbn: true,
  publisher: '',
});

export default function PublicationsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isPersonal = user?.role === 'lecturer' || user?.role === 'student';
  const isFacultyLeader = user?.role === 'faculty_leader';

  const [pubTypeTab, setPubTypeTab] = useUrlState('type', '');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [classFilter, setClassFilter] = useUrlState('idx', '');
  const [contributorGroup, setContributorGroup] = useUrlState('actor', '');
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [sortBy, setSortBy] = useUrlState('sort', 'year_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(emptyPubForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detailItem, setDetailItem] = useState(null);
  const [deletingItem, setDeletingItem] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);
  const [lookingUpDoi, setLookingUpDoi] = useState(false);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const listQuery = useQuery({
    queryKey: [
      'publications',
      {
        page,
        limit,
        keyword: debouncedKw,
        publicationType: pubTypeTab,
        unitId: unitFilter,
        classification: pubTypeTab === 'proceeding' ? '' : classFilter,
        contributorGroup,
        viewScope: isPersonal ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    queryFn: () =>
      publicationsApi.list({
        page,
        limit,
        keyword: debouncedKw,
        publicationType: pubTypeTab || undefined,
        unitId: unitFilter || undefined,
        classification: pubTypeTab !== 'proceeding' && classFilter ? classFilter : undefined,
        contributorGroup: contributorGroup || undefined,
        viewScope: isPersonal && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));

  const suggestCode = async (pType = form.publicationType, uId = form.unitId) => {
    try {
      const u = units.find((x) => x._id === uId);
      const res = await publicationsApi.suggestCode({
        publicationType: pType,
        unitCode: u?.code || '',
      });
      if (res?.data?.code) setForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreate = async () => {
    const next = emptyPubForm();
    if (pubTypeTab) next.publicationType = pubTypeTab;
    setEditingItem(null);
    setPendingFiles([]);
    setFieldErrors({});
    setForm(next);
    setModalOpen(true);
    await suggestCode(next.publicationType, '');
  };

  const openEdit = (row) => {
    setEditingItem(row);
    setPendingFiles([]);
    setFieldErrors({});
    setForm({
      publicationType: row.publicationType || 'journal',
      code: row.code || '',
      title: row.title || '',
      authors: row.authors || [],
      publishYear: String(row.publishYear || new Date().getFullYear()),
      unitId: row.unitId?._id || row.unitId || '',
      doi: row.doi || '',
      url: row.url || '',
      fundingSource: row.fundingSource || '',
      journalName: row.journalName || '',
      issn: row.issn || '',
      volume: row.volume || '',
      issue: row.issue || '',
      pages: row.pages || '',
      acceptedDate: row.acceptedDate ? String(row.acceptedDate).slice(0, 10) : '',
      publishedDate: row.publishedDate ? String(row.publishedDate).slice(0, 10) : '',
      hdcdgsScore: row.hdcdgsScore !== null && row.hdcdgsScore !== undefined ? String(row.hdcdgsScore) : '',
      journalClassifications: row.journalClassifications || [],
      conferenceName: row.conferenceName || '',
      isbn: row.isbn || '',
      proceedingLevel: row.proceedingLevel || 'quoc_gia_co_isbn',
      hasIsbn: row.hasIsbn !== false,
      publisher: row.publisher || '',
    });
    setModalOpen(true);
  };

  const toggleClassification = (val) => {
    setForm((p) => {
      const exists = p.journalClassifications.includes(val);
      return {
        ...p,
        journalClassifications: exists
          ? p.journalClassifications.filter((c) => c !== val)
          : [...p.journalClassifications, val],
      };
    });
  };

  const handleLookupDoi = async () => {
    if (!form.doi.trim()) {
      toast.warning('Vui lòng dán mã DOI (VD: 10.1038/s41586-021-03819-2) trước khi tra cứu.');
      return;
    }
    setLookingUpDoi(true);
    try {
      const res = await publicationsApi.lookupDoi(form.doi);
      const d = res.data;
      if (d) {
        setForm((prev) => ({
          ...prev,
          doi: d.doi || prev.doi,
          publicationType: d.publicationType || prev.publicationType,
          title: d.title || prev.title,
          publishYear: String(d.publishYear || prev.publishYear),
          publishedDate: d.publishedDate || prev.publishedDate,
          journalName: d.journalName || prev.journalName,
          issn: d.issn || prev.issn,
          conferenceName: d.conferenceName || prev.conferenceName,
          isbn: d.isbn || prev.isbn,
          volume: d.volume || prev.volume,
          issue: d.issue || prev.issue,
          pages: d.pages || prev.pages,
          publisher: d.publisher || prev.publisher,
          url: d.url || prev.url,
          authors: d.authors?.length ? d.authors : prev.authors,
        }));
        if (!editingItem && d.publicationType && d.publicationType !== form.publicationType) {
          await suggestCode(d.publicationType, form.unitId);
        }
      }
      if (d?.duplicateRecord) {
        toast.warning(res.message);
      } else {
        toast.success(res.message);
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLookingUpDoi(false);
    }
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        ...form,
        publishYear: Number(form.publishYear),
        unitId: form.unitId || null,
        hdcdgsScore: form.hdcdgsScore === '' ? null : Number(form.hdcdgsScore),
      };

      const res = editingItem
        ? await publicationsApi.update(editingItem._id, {
            ...payload,
            expectedUpdatedAt: editingItem.updatedAt,
          })
        : await publicationsApi.create(payload);

      if (!editingItem && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M06', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['publications'] });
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
      await publicationsApi.softDelete(deletingItem._id);
      toast.success('Đã đánh dấu xóa công bố khoa học.');
      setDeletingItem(null);
      queryClient.invalidateQueries({ queryKey: ['publications'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await publicationsApi.restore(row._id);
      toast.success('Đã khôi phục công bố khoa học.');
      queryClient.invalidateQueries({ queryKey: ['publications'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const columns = [
    {
      key: 'code',
      header: 'Mã số',
      render: (r) => {
        const isStuLead =
          /^SV-/i.test(String(r.authors?.[0]?.code || '')) ||
          (r.authors || []).some((a) => /^SV-/i.test(String(a.code || '')));
        return (
          <div className="space-y-1">
            <span className="font-mono font-bold text-primary block">{r.code}</span>
            <Badge variant={isStuLead ? 'success' : 'neutral'} className="text-[10px]">
              {isStuLead ? 'NCKH Sinh viên' : 'NCKH Giảng viên'}
            </Badge>
          </div>
        );
      },
    },
    {
      key: 'title',
      header: 'Bài báo / Công trình công bố',
      render: (r) => (
        <div className="max-w-md">
          <p className="font-semibold text-heading line-clamp-2">{r.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tác giả: <strong>{(r.authors || []).map((a) => a.fullName).join(', ') || '—'}</strong>
          </p>
          {r.doi && <p className="text-[11px] font-mono text-primary mt-0.5">DOI: {r.doi}</p>}
        </div>
      ),
    },
    {
      key: 'venue',
      header: 'Nơi công bố (Tạp chí / Hội thảo)',
      render: (r) => (
        <div className="text-xs max-w-xs">
          <Badge variant={r.publicationType === 'journal' ? 'indigo' : 'neutral'} className="mb-1">
            {r.publicationType === 'journal' ? 'Tạp chí' : 'Kỷ yếu'}
          </Badge>
          <p className="font-semibold text-foreground truncate">
            {r.journalName || r.conferenceName || '—'}
          </p>
          <p className="text-muted-foreground font-mono">
            {r.issn ? `ISSN: ${r.issn}` : r.isbn ? `ISBN: ${r.isbn}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'publishYear',
      header: 'Năm',
      align: 'center',
      render: (r) => <span className="font-mono font-bold">{r.publishYear}</span>,
    },
    {
      key: 'indexing',
      header: 'Chỉ mục / Phân loại',
      render: (r) =>
        r.publicationType === 'journal' ? (
          <div className="flex flex-wrap gap-1">
            {(r.journalClassifications || []).length > 0 ? (
              r.journalClassifications.map((c) => (
                <Badge key={c} variant={c.startsWith('scopus') || c.startsWith('wos') ? 'success' : 'neutral'}>
                  {JOURNAL_CLASS_OPTIONS.find((o) => o.value === c)?.label || c}
                </Badge>
              ))
            ) : (
              <span className="text-xs text-muted-foreground">—</span>
            )}
          </div>
        ) : (
          <Badge variant="neutral">
            {PROCEEDING_LEVEL_OPTIONS.find((o) => o.value === r.proceedingLevel)?.label || r.proceedingLevel}
          </Badge>
        ),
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
        code="M06 · F03"
        title={
          isPersonal
            ? `Công bố Khoa học & Kỷ yếu – ${user?.unit?.name || 'Khoa'}`
            : isFacultyLeader
              ? `Công bố Khoa học – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Công bố Khoa học (Tạp chí & Kỷ yếu)'
        }
        description="Quản lý bài báo đăng tạp chí trong nước (HĐCDGS, TT27/2025), quốc tế (Scopus Q1–Q4, WoS), báo cáo kỷ yếu hội thảo của Giảng viên & Sinh viên theo Khoa và kiểm soát chống trùng DOI."
        actions={
          <>
            <ExcelActionBar
              reportScope="M06"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () =>
                      window.open(
                        publicationsApi.buildExportUrl({
                          keyword: debouncedKw,
                          publicationType: pubTypeTab,
                          contributorGroup,
                          unitId: canFilterByUnit ? unitFilter : user?.unit?._id || '',
                        }),
                        '_blank'
                      )
                  : undefined
              }
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm công bố
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="vhb-chip-scroll">
          {[
            { value: '', label: 'Tất cả công bố' },
            { value: 'journal', label: 'Bài báo Tạp chí' },
            { value: 'proceeding', label: 'Kỷ yếu / Hội thảo' },
          ].map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setPubTypeTab(t.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                pubTypeTab === t.value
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
            <span>Hiển thị công bố đã xóa mềm</span>
          </label>
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo tên bài, tên tác giả, tên tạp chí/hội thảo (không dấu), mã hoặc DOI..."
        hasActiveFilters={Boolean(
          unitFilter || classFilter || contributorGroup || (isPersonal && viewScope === 'mine')
        )}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'year_desc', label: 'Năm xuất bản: Mới → Cũ' },
          { value: 'year_asc', label: 'Năm xuất bản: Cũ → Mới' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'code_asc', label: 'Mã công bố (A → Z)' },
        ]}
        onReset={() => {
          setKeyword('');
          setUnitFilter('');
          setClassFilter('');
          setContributorGroup('');
          setViewScope('faculty');
          setSortBy('year_desc');
          setPage(1);
        }}
        filters={[
          {
            key: 'contributorGroup',
            label: 'Đối tượng bài NCKH',
            placeholder: isFacultyLeader || isPersonal ? 'Tất cả trong Khoa' : 'Tất cả (GV & SV)',
            value: contributorGroup,
            onChange: (v) => {
              setContributorGroup(v);
              setPage(1);
            },
            options: [
              { value: 'lecturer', label: 'Bài NCKH của Giảng viên' },
              { value: 'student', label: 'Bài NCKH của Sinh viên' },
            ],
          },
          ...(isPersonal
            ? [
                {
                  key: 'viewScope',
                  label: 'Phạm vi hiển thị',
                  placeholder: 'Tất cả bài trong Khoa',
                  value: viewScope === 'mine' ? 'mine' : '',
                  onChange: (v) => {
                    setViewScope(v || 'faculty');
                    setPage(1);
                  },
                  options: [{ value: 'mine', label: 'Bài báo tôi là tác giả' }],
                },
              ]
            : []),
          ...(pubTypeTab !== 'proceeding'
            ? [
                {
                  key: 'classification',
                  label: 'Chỉ mục tạp chí',
                  placeholder: 'Tất cả chỉ mục',
                  value: classFilter,
                  onChange: (v) => {
                    setClassFilter(v);
                    setPage(1);
                  },
                  options: JOURNAL_CLASS_OPTIONS,
                },
              ]
            : []),
          ...(canFilterByUnit
            ? [
                {
                  key: 'unit',
                  label: 'Đơn vị / Khoa',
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingItem ? `Cập nhật công bố: ${editingItem.code}` : 'Thêm mới Công bố Khoa học (Form F03)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={handleSave}>
              Lưu công bố (F03)
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          {/* Tiện ích điền tự động 1 chạm từ mã DOI quốc tế (CrossRef API) */}
          <div className="p-3.5 rounded-xl bg-surface-subtle border border-border flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <Input
                label="Điền nhanh tự động qua mã DOI quốc tế (CrossRef API)"
                placeholder="Dán mã DOI hoặc link https://doi.org/10.xxxx/... rồi bấm Tự điền"
                value={form.doi}
                error={fieldErrors.doi}
                onChange={(e) => setForm((p) => ({ ...p, doi: e.target.value }))}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="md"
              leftIcon={Search}
              loading={lookingUpDoi}
              onClick={handleLookupDoi}
            >
              Tự điền từ DOI
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Loại công bố"
              required
              value={form.publicationType}
              onChange={(e) => {
                const pt = e.target.value;
                setForm((p) => ({ ...p, publicationType: pt }));
                if (!editingItem) suggestCode(pt, form.unitId);
              }}
              options={[
                { value: 'journal', label: 'Tạp chí khoa học' },
                { value: 'proceeding', label: 'Kỷ yếu hội thảo' },
              ]}
            />
            <Input
              label="Mã công bố"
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
            <Input
              label="Năm xuất bản"
              type="number"
              required
              value={form.publishYear}
              onChange={(e) => setForm((p) => ({ ...p, publishYear: e.target.value }))}
            />
            <Select
              label="Đơn vị chủ trì"
              placeholder="-- Chọn Khoa / Viện --"
              value={form.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setForm((p) => ({ ...p, unitId: uId }));
                if (!editingItem) suggestCode(form.publicationType, uId);
              }}
              options={unitOptions}
            />
          </div>

          <Input
            label="Tên bài báo / công trình công bố"
            required
            value={form.title}
            error={fieldErrors.title}
            onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
            placeholder="Nhập chính xác tiêu đề bài báo..."
          />

          <PersonSnapshotPicker
            label="Danh sách Tác giả (Mỗi tác giả có thể kiêm Tác giả chính & Tác giả liên hệ)"
            items={form.authors}
            onChange={(authors) => setForm((p) => ({ ...p, authors }))}
            roleOptions={AUTHOR_ROLE_OPTIONS}
            defaultRole="tac_gia_chinh"
            multiRole
            error={fieldErrors.authors}
          />

          {form.publicationType === 'journal' ? (
            <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Thông tin Tạp chí Khoa học (Form F03 – Nhánh Tạp chí)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <Input
                    label="Tên Tạp chí"
                    required
                    value={form.journalName}
                    error={fieldErrors.journalName}
                    onChange={(e) => setForm((p) => ({ ...p, journalName: e.target.value }))}
                  />
                </div>
                <Input
                  label="Chỉ số ISSN / e-ISSN"
                  placeholder="VD: 2169-3536"
                  value={form.issn}
                  onChange={(e) => setForm((p) => ({ ...p, issn: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <Input
                  label="Tập (Vol)"
                  value={form.volume}
                  onChange={(e) => setForm((p) => ({ ...p, volume: e.target.value }))}
                />
                <Input
                  label="Số (Issue)"
                  value={form.issue}
                  onChange={(e) => setForm((p) => ({ ...p, issue: e.target.value }))}
                />
                <Input
                  label="Trang"
                  placeholder="12-25"
                  value={form.pages}
                  onChange={(e) => setForm((p) => ({ ...p, pages: e.target.value }))}
                />
                <Input
                  label="Điểm HĐCDGS"
                  type="number"
                  step="0.25"
                  min="0"
                  placeholder="VD: 1.0"
                  value={form.hdcdgsScore}
                  onChange={(e) => setForm((p) => ({ ...p, hdcdgsScore: e.target.value }))}
                />
                <Input
                  label="Ngày chấp nhận"
                  type="date"
                  value={form.acceptedDate}
                  error={fieldErrors.acceptedDate}
                  onChange={(e) => setForm((p) => ({ ...p, acceptedDate: e.target.value }))}
                />
                <Input
                  label="Ngày xuất bản"
                  type="date"
                  value={form.publishedDate}
                  onChange={(e) => setForm((p) => ({ ...p, publishedDate: e.target.value }))}
                />
              </div>

              <div>
                <p className="text-xs font-semibold text-heading mb-2">
                  Phân loại Tạp chí (Checkbox chọn được nhiều theo đặc tả F03):
                </p>
                <div className="flex flex-wrap gap-2">
                  {JOURNAL_CLASS_OPTIONS.map((opt) => {
                    const checked = form.journalClassifications.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => toggleClassification(opt.value)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          checked
                            ? 'bg-primary text-white border-primary'
                            : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Thông tin Kỷ yếu / Hội thảo (Form F03 – Nhánh Kỷ yếu)
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Tên Hội thảo / Kỷ yếu"
                  required
                  value={form.conferenceName}
                  error={fieldErrors.conferenceName}
                  onChange={(e) => setForm((p) => ({ ...p, conferenceName: e.target.value }))}
                />
                <Select
                  label="Phân loại cấp Hội thảo"
                  value={form.proceedingLevel}
                  onChange={(e) => setForm((p) => ({ ...p, proceedingLevel: e.target.value }))}
                  options={PROCEEDING_LEVEL_OPTIONS}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Input
                  label="Chỉ số ISBN / e-ISBN"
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
                  label="Trang"
                  placeholder="45-58"
                  value={form.pages}
                  onChange={(e) => setForm((p) => ({ ...p, pages: e.target.value }))}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Chỉ số DOI (Kiểm tra không trùng)"
              placeholder="10.1016/j.future.2026..."
              value={form.doi}
              error={fieldErrors.doi}
              onChange={(e) => setForm((p) => ({ ...p, doi: e.target.value }))}
            />
            <Input
              label="Đường dẫn bài báo (URL)"
              placeholder="https://..."
              value={form.url}
              onChange={(e) => setForm((p) => ({ ...p, url: e.target.value }))}
            />
            <Input
              label="Nguồn tài trợ / Mã đề tài gắn kèm"
              value={form.fundingSource}
              onChange={(e) => setForm((p) => ({ ...p, fundingSource: e.target.value }))}
            />
          </div>

          <FormEvidenceSection
            refModule="M06"
            recordId={editingItem?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Toàn văn bài báo PDF, Trang bìa/Mục lục Kỷ yếu & Minh chứng chỉ mục (UC08)"
          />
        </form>
      </Modal>

      <Drawer
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem ? `${detailItem.code} – Chi tiết Công bố` : 'Chi tiết'}
        subtitle={detailItem?.publicationType === 'journal' ? 'Bài báo Tạp chí' : 'Báo cáo Kỷ yếu Hội thảo'}
      >
        {detailItem && (
          <div className="space-y-5 text-xs">
            <div>
              <h3 className="text-sm font-bold text-heading leading-snug">{detailItem.title}</h3>
              <p className="text-muted-foreground mt-1">
                {detailItem.journalName || detailItem.conferenceName} · Năm {detailItem.publishYear}
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-muted/60 space-y-1.5">
              {detailItem.doi && (
                <p>
                  <span className="text-muted-foreground">DOI:</span>{' '}
                  <strong className="font-mono">{detailItem.doi}</strong>
                </p>
              )}
              {(detailItem.issn || detailItem.isbn) && (
                <p>
                  <span className="text-muted-foreground">{detailItem.issn ? 'ISSN:' : 'ISBN:'}</span>{' '}
                  <strong className="font-mono">{detailItem.issn || detailItem.isbn}</strong>
                </p>
              )}
              {detailItem.url && (
                <a
                  href={detailItem.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                >
                  <span>Mở liên kết bài báo gốc</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div>
              <h4 className="font-bold text-heading uppercase mb-2">Nhóm tác giả</h4>
              <ul className="divide-y divide-border rounded-xl border border-border bg-card">
                {(detailItem.authors || []).map((a, i) => (
                  <li key={i} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold">{a.fullName}</span>
                    <div className="flex flex-wrap gap-1">
                      {(a.roles || []).map((r) => (
                        <Badge key={r} variant="indigo">
                          {AUTHOR_ROLE_OPTIONS.find((o) => o.value === r)?.label || r}
                        </Badge>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="font-bold text-heading uppercase">Tệp bài báo / Minh chứng (UC08)</h4>
              <EvidenceManager
                refModule="M06"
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
        title="Nhập danh sách Công bố Khoa học từ Excel (UC09)"
        templateEndpoint="/publications/excel/template"
        previewEndpoint="/publications/excel/preview"
        importEndpoint="/publications/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['publications'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleDelete}
        title="Xóa mềm công bố khoa học"
        description={`Đánh dấu xóa bài báo "${deletingItem?.title}" (${deletingItem?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
