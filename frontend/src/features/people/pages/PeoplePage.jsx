import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles, ExternalLink, Printer, KeyRound } from 'lucide-react';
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
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { peopleApi } from '../api/people.api.js';
import { PersonPasswordResetModal } from '../components/PersonPasswordResetModal.jsx';
import { ScientificCvModal } from '../components/ScientificCvModal.jsx';

const PERSON_TYPE_TABS = [
  { value: '', label: 'Tất cả nhân sự' },
  { value: 'lecturer', label: 'Giảng viên' },
  { value: 'expert', label: 'Chuyên gia ngoài trường' },
  { value: 'student', label: 'Sinh viên' },
];

const PERSON_TYPE_BADGE = {
  lecturer: { label: 'Giảng viên', variant: 'indigo' },
  expert: { label: 'Chuyên gia', variant: 'warning' },
  student: { label: 'Sinh viên', variant: 'success' },
};

const personSchema = z.object({
  personType: z.enum(['lecturer', 'expert', 'student']),
  code: z.string().trim().min(2, 'Vui lòng nhập mã số hồ sơ'),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên'),
  gender: z.enum(['nam', 'nu', 'khac', '']).default(''),
  dateOfBirth: z.string().default(''),
  email: z
    .string()
    .trim()
    .default('')
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Định dạng email không hợp lệ'),
  phone: z.string().trim().default(''),
  unitId: z.string().default(''),
  academicDegree: z.string().default(''),
  major: z.string().trim().default(''),
  studentClass: z.string().trim().default(''),
  cohort: z.string().trim().default(''),
  isInternal: z.boolean().default(true),
  externalOrganization: z.string().trim().default(''),
  orcid: z.string().trim().default(''),
  scopusId: z.string().trim().default(''),
  wosId: z.string().trim().default(''),
  googleScholarUrl: z.string().trim().default(''),
  hIndex: z.string().default(''),
  contractInfo: z.string().trim().default(''),
  conflictOfInterestNote: z.string().trim().default(''),
  isActive: z.boolean().default(true),
});

export default function PeoplePage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const isStaff = useAuthStore((s) => s.isStaff());
  const canManageAccountPassword = isAdmin || isStaff;
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const canViewExpertSecrets = useAuthStore((s) => s.canViewExpertSecrets());
  const isFacultyLeader = user?.role === 'faculty_leader';

  const [personTypeFilter, setPersonTypeFilter] = useUrlState('type', '');
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [cohortFilter, setCohortFilter] = useUrlState('cohort', '');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [sortBy, setSortBy] = useUrlState('sort', 'updated_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState(null);
  const [detailPerson, setDetailPerson] = useState(null);
  const [cvPersonId, setCvPersonId] = useState(null);
  const [passwordResetPerson, setPasswordResetPerson] = useState(null);
  const [deletingPerson, setDeletingPerson] = useState(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [suggestingCode, setSuggestingCode] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const degreesQuery = useQuery({
    queryKey: ['catalogs', 'hoc_vi'],
    queryFn: () => catalogsApi.listItems({ all: 'true', type: 'hoc_vi', activeOnly: 'true' }),
  });

  const peopleQuery = useQuery({
    queryKey: [
      'people',
      {
        page,
        limit,
        keyword: debouncedKw,
        personType: personTypeFilter,
        unitId: unitFilter,
        cohort: cohortFilter,
        sortBy,
        includeDeleted,
      },
    ],
    queryFn: () =>
      peopleApi.list({
        page,
        limit,
        keyword: debouncedKw,
        personType: personTypeFilter || undefined,
        unitId: unitFilter || undefined,
        cohort: cohortFilter || undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(personSchema),
    defaultValues: {
      personType: 'lecturer',
      code: '',
      fullName: '',
      gender: '',
      email: '',
      phone: '',
      unitId: '',
      academicDegree: '',
      studentClass: '',
      cohort: '',
      isInternal: true,
      externalOrganization: '',
      orcid: '',
      scopusId: '',
      wosId: '',
      googleScholarUrl: '',
      hIndex: '',
      contractInfo: '',
      conflictOfInterestNote: '',
      isActive: true,
    },
  });

  const watchedType = watch('personType');
  const watchedUnitId = watch('unitId');
  const watchedIsInternal = watch('isInternal');

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));
  const degreeOptions = (degreesQuery.data?.data || []).map((d) => ({ value: d.name, label: d.name }));

  const fetchSuggestedCode = async (typeOverride, unitIdOverride) => {
    setSuggestingCode(true);
    try {
      const targetType = typeOverride || watchedType || 'lecturer';
      const selectedUnit = units.find((u) => u._id === (unitIdOverride ?? watchedUnitId));
      const res = await peopleApi.suggestCode({
        personType: targetType,
        unitCode: selectedUnit?.code || '',
      });
      if (res?.data?.code) {
        setValue('code', res.data.code, { shouldValidate: true });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSuggestingCode(false);
    }
  };

  const openCreate = async () => {
    const defaultType = personTypeFilter || 'lecturer';
    setEditingPerson(null);
    setPendingFiles([]);
    reset({
      personType: defaultType,
      code: '',
      fullName: '',
      gender: '',
      dateOfBirth: '',
      email: '',
      phone: '',
      unitId: unitFilter || '',
      academicDegree: '',
      major: '',
      studentClass: '',
      cohort: '',
      isInternal: defaultType !== 'expert',
      externalOrganization: '',
      orcid: '',
      scopusId: '',
      wosId: '',
      googleScholarUrl: '',
      hIndex: '',
      contractInfo: '',
      conflictOfInterestNote: '',
      isActive: true,
    });
    setModalOpen(true);
    await fetchSuggestedCode(defaultType, unitFilter || '');
  };

  const openEdit = (row) => {
    setEditingPerson(row);
    setPendingFiles([]);
    reset({
      personType: row.personType,
      code: row.code,
      fullName: row.fullName,
      gender: row.gender || '',
      dateOfBirth: row.dateOfBirth ? String(row.dateOfBirth).slice(0, 10) : '',
      email: row.email || '',
      phone: row.phone || '',
      unitId: row.unitId?._id || row.unitId || '',
      academicDegree: row.academicDegree || '',
      major: row.major || '',
      studentClass: row.studentClass || '',
      cohort: row.cohort || '',
      isInternal: row.isInternal !== false,
      externalOrganization: row.externalOrganization || '',
      orcid: row.orcid || '',
      scopusId: row.scopusId || '',
      wosId: row.wosId || '',
      googleScholarUrl: row.googleScholarUrl || '',
      hIndex: row.hIndex !== null && row.hIndex !== undefined ? String(row.hIndex) : '',
      contractInfo: row.contractInfo || '',
      conflictOfInterestNote: row.conflictOfInterestNote || '',
      isActive: row.isActive,
    });
    setModalOpen(true);
  };

  const onSave = async (values) => {
    try {
      const payload = {
        ...values,
        dateOfBirth: values.dateOfBirth || null,
        unitId: values.unitId || null,
        hIndex: values.hIndex === '' ? null : Number(values.hIndex),
      };

      if (editingPerson) {
        await peopleApi.update(editingPerson._id, {
          ...payload,
          expectedUpdatedAt: editingPerson.updatedAt,
        });
        toast.success('Đã cập nhật hồ sơ nhân sự.');
      } else {
        const res = await peopleApi.create(payload);
        if (res?.data?._id && pendingFiles.length > 0) {
          await uploadPendingEvidenceFiles('M03', res.data._id, pendingFiles);
        }
        toast.success('Đã thêm mới hồ sơ nhân sự.');
      }
      setPendingFiles([]);
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['people'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      if (err.errors?.code) {
        setError('code', { message: err.errors.code });
      } else {
        toast.error(err.message);
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPerson) return;
    try {
      await peopleApi.softDelete(deletingPerson._id);
      toast.success('Đã đánh dấu xóa hồ sơ nhân sự.');
      setDeletingPerson(null);
      queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (row) => {
    try {
      await peopleApi.restore(row._id);
      toast.success('Đã khôi phục hồ sơ nhân sự.');
      queryClient.invalidateQueries({ queryKey: ['people'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleExportExcel = () => {
    const url = peopleApi.buildExportUrl({
      keyword: debouncedKw,
      personType: personTypeFilter,
      unitId: unitFilter,
    });
    window.open(url, '_blank');
  };

  const columns = [
    {
      key: 'code',
      header: 'Mã hồ sơ',
      render: (r) => (
        <span className="font-mono font-bold text-primary whitespace-nowrap">{r.code}</span>
      ),
    },
    {
      key: 'fullName',
      header: 'Họ và tên / Học vị',
      render: (r) => (
        <div className="min-w-0">
          <p className="font-semibold text-heading">{r.fullName}</p>
          <p className="text-xs text-muted-foreground break-words line-clamp-2">
            {[
              r.academicDegree || r.major,
              r.dateOfBirth ? `NS: ${formatDateVN(r.dateOfBirth)}` : '',
              r.email,
            ]
              .filter(Boolean)
              .join(' · ') || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'personType',
      header: 'Phân loại',
      render: (r) => {
        const cfg = PERSON_TYPE_BADGE[r.personType] || { label: r.personType, variant: 'neutral' };
        return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
      },
    },
    {
      key: 'unit',
      header: 'Đơn vị / Ngành & Lớp',
      className: 'min-w-[165px] lg:w-[20%]',
      render: (r) => (
        <div>
          <p className="text-sm font-medium text-heading">{r.unitId?.name || r.externalOrganization || '—'}</p>
          {r.personType === 'student' && (r.major || r.studentClass || r.cohort) && (
            <p className="text-xs text-muted-foreground">
              {[r.major, r.studentClass, r.cohort].filter(Boolean).join(' · ')}
            </p>
          )}
          {r.personType === 'expert' && !r.isInternal && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">Chuyên gia ngoài trường</p>
          )}
        </div>
      ),
    },
    {
      key: 'academicIds',
      header: 'Học thuật / Lớp',
      render: (r) => {
        if (r.personType === 'student') {
          return (
            <div className="text-xs space-y-0.5">
              {r.studentClass && (
                <p className="font-semibold text-heading">Lớp: {r.studentClass}</p>
              )}
              {r.cohort && <p className="text-muted-foreground">{r.cohort}</p>}
            </div>
          );
        }
        return r.orcid || r.hIndex !== null ? (
          <div className="text-xs min-w-0">
            {r.orcid && (
              <p
                title={`ORCID: ${r.orcid}`}
                className="font-mono text-[11.5px] text-muted-foreground truncate max-w-[185px] 2xl:max-w-none"
              >
                ORCID: {r.orcid}
              </p>
            )}
            {r.hIndex !== null && r.hIndex !== undefined && (
              <p className="text-muted-foreground">
                h-index: <strong>{r.hIndex}</strong>
              </p>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
    },
    {
      key: 'status',
      header: 'Trạng thái',
      align: 'center',
      render: (r) =>
        r.deletedAt ? (
          <Badge variant="danger">Đã xóa mềm</Badge>
        ) : (
          <StatusBadge status={r.isActive ? 'active' : 'inactive'} />
        ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {!r.deletedAt && (
            <button
              type="button"
              onClick={() => setCvPersonId(r._id)}
              title="Xuất Phiếu Lý lịch Khoa học & Xác nhận Giờ NCKH (PDF / Word)"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-accent-soft cursor-pointer"
            >
              <Printer className="w-4 h-4" />
            </button>
          )}
          {canManageAccountPassword && !r.deletedAt && (
            <button
              type="button"
              onClick={() => setPasswordResetPerson(r)}
              title="Cấp / Đặt lại mật khẩu đăng nhập cho Sinh viên hoặc Nhân sự này"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/15 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
            </button>
          )}
          {canWrite &&
            (r.deletedAt ? (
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
                  title="Chỉnh sửa hồ sơ"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingPerson(r)}
                  title="Xóa mềm hồ sơ"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-2.5 2xl:space-y-3.5">
      <PageHeader
        title={
          isFacultyLeader
            ? `Đội ngũ Giảng viên & Sinh viên NCKH – ${user?.unit?.name || 'Khoa'}`
            : 'Hồ sơ Giảng viên, Chuyên gia & Sinh viên'
        }
        description={
          isFacultyLeader
            ? 'Danh sách giảng viên và sinh viên nghiên cứu khoa học thuộc Khoa/Viện, hỗ trợ tra cứu thông tin học thuật và xuất Phiếu Lý lịch Khoa học (PDF/Word).'
            : 'Quản lý dữ liệu nhân sự KHCN tập trung, thông tin định danh học thuật quốc tế (ORCID, Scopus, WoS, h-index), hợp đồng chuyên gia và tệp minh chứng.'
        }
        actions={
          <>
            <ExcelActionBar
              reportScope="M03"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportModalOpen(true) : undefined}
              onExportClick={canExport ? handleExportExcel : undefined}
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={openCreate}>
                Thêm hồ sơ nhân sự
              </Button>
            )}
          </>
        }
      />

      {/* Tabs lọc nhanh Giảng viên / Chuyên gia / Sinh viên */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="vhb-chip-scroll">
          {PERSON_TYPE_TABS.filter((t) => !isFacultyLeader || t.value !== 'expert').map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setPersonTypeFilter(t.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                personTypeFilter === t.value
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
              className="rounded border-border text-primary focus:ring-primary"
            />
            <span>Hiển thị hồ sơ đã xóa mềm</span>
          </label>
        )}
      </div>

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo họ tên (có dấu / không dấu), MSSV/mã CB, ngành học, lớp, email hoặc ORCID..."
        hasActiveFilters={Boolean(unitFilter || cohortFilter)}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'title_asc', label: 'Họ tên (A → Z)' },
          { value: 'code_asc', label: 'Mã nhân sự / MSSV (A → Z)' },
          { value: 'newest', label: 'Ngày thêm mới nhất' },
        ]}
        onReset={() => {
          setKeyword('');
          setUnitFilter('');
          setCohortFilter('');
          setSortBy('updated_desc');
          setPage(1);
        }}
        filters={[
          ...(canFilterByUnit
            ? [
                {
                  key: 'unitId',
                  label: 'Khoa / Đơn vị',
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
          ...(personTypeFilter === '' || personTypeFilter === 'student'
            ? [
                {
                  key: 'cohort',
                  label: 'Khóa / Hệ đào tạo',
                  placeholder: 'Tất cả các khóa SV',
                  value: cohortFilter,
                  onChange: (v) => {
                    setCohortFilter(v);
                    setPage(1);
                  },
                  options: [
                    { value: 'K26', label: 'Khóa K26 (2026–2030)' },
                    { value: 'K25', label: 'Khóa K25 (2025–2029)' },
                    { value: 'K24', label: 'Khóa K24 (2024–2028)' },
                    { value: 'K23', label: 'Khóa K23 (2023–2027)' },
                    { value: 'K22', label: 'Khóa K22 (2022–2026)' },
                    { value: 'K21', label: 'Khóa K21 (2021–2025)' },
                    { value: 'Liên thông', label: 'Hệ Liên thông Đại học' },
                  ],
                },
              ]
            : []),
        ]}
      />

      <DataTable
        columns={columns}
        data={peopleQuery.data?.data || []}
        loading={peopleQuery.isLoading}
        onRowClick={(row) => setDetailPerson(row)}
        onResetFilters={() => {
          setKeyword('');
          setUnitFilter('');
          setPersonTypeFilter('');
        }}
        pagination={{
          page: peopleQuery.data?.meta?.page || page,
          limit: peopleQuery.data?.meta?.limit || limit,
          total: peopleQuery.data?.meta?.total || 0,
          onPageChange: setPage,
          onLimitChange: (l) => {
            setLimit(l);
            setPage(1);
          },
        }}
      />

      {/* Modal Thêm mới / Cập nhật Nhân sự & Form F07 Chuyên gia */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingPerson
            ? `Cập nhật hồ sơ: ${editingPerson.fullName} (${editingPerson.code})`
            : 'Thêm mới hồ sơ Nhân sự / Chuyên gia'
        }
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={isSubmitting} onClick={handleSubmit(onSave)}>
              Lưu hồ sơ
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit(onSave)} className="space-y-5">
          {/* Nhóm 1: Định danh cơ bản */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Nhóm hồ sơ"
              required
              options={[
                { value: 'lecturer', label: 'Giảng viên / Cán bộ' },
                { value: 'expert', label: 'Chuyên gia ngoài trường' },
                { value: 'student', label: 'Sinh viên' },
              ]}
              {...register('personType', {
                onChange: (e) => {
                  if (!editingPerson) fetchSuggestedCode(e.target.value, watchedUnitId);
                },
              })}
            />

            <Input
              label="Mã số hồ sơ / Mã CB / MSSV"
              required
              placeholder="VD: GV-CNTT-2026-001"
              error={errors.code?.message}
              rightAddon={
                <button
                  type="button"
                  onClick={() => fetchSuggestedCode()}
                  disabled={suggestingCode}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft hover:bg-primary/20 text-primary text-[11px] font-semibold"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>{suggestingCode ? '...' : 'Gợi ý'}</span>
                </button>
              }
              {...register('code')}
            />

            <Select
              label="Giới tính"
              placeholder="-- Chọn --"
              options={[
                { value: 'nam', label: 'Nam' },
                { value: 'nu', label: 'Nữ' },
                { value: 'khac', label: 'Khác' },
              ]}
              {...register('gender')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Họ và tên"
                required
                placeholder="Nhập họ và tên đầy đủ"
                error={errors.fullName?.message}
                {...register('fullName')}
              />
            </div>

            {watchedType !== 'student' ? (
              <Select
                label="Học vị / Chức danh"
                placeholder="-- Chọn học vị --"
                options={degreeOptions}
                {...register('academicDegree')}
              />
            ) : (
              <Input
                label="Khóa đào tạo"
                placeholder="VD: K18"
                {...register('cohort')}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Đơn vị trực thuộc (Trong trường)"
              placeholder="-- Chọn Khoa / Viện / Phòng --"
              options={unitOptions}
              {...register('unitId', {
                onChange: (e) => {
                  if (!editingPerson) fetchSuggestedCode(watchedType, e.target.value);
                },
              })}
            />
            <Input
              label="Email liên hệ"
              type="email"
              placeholder="example@vhb.edu.vn"
              error={errors.email?.message}
              {...register('email')}
            />
            <Input
              label="Số điện thoại"
              placeholder="09xxxxxxxx"
              {...register('phone')}
            />
          </div>

          {/* Nhóm trường riêng Sinh viên */}
          {watchedType === 'student' && (
            <div className="p-4 rounded-xl bg-surface-subtle border border-border grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Ngày sinh"
                type="date"
                {...register('dateOfBirth')}
              />
              <Input
                label="Ngành đào tạo"
                placeholder="VD: Công nghệ thông tin / Y khoa"
                {...register('major')}
              />
              <Input
                label="Lớp hành chính"
                placeholder="VD: 523CNT / 524YDK02"
                {...register('studentClass')}
              />
            </div>
          )}

          {/* Nhóm trường học thuật & Form F07 Chuyên gia */}
          {watchedType !== 'student' && (
            <div className="p-4 rounded-xl bg-surface-subtle border border-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Hồ sơ học thuật quốc tế &amp; Thông tin Chuyên gia
                </p>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                  <input type="checkbox" {...register('isInternal')} />
                  <span>Nhân sự thuộc biên chế trong trường VHB</span>
                </label>
              </div>

              {!watchedIsInternal && (
                <Input
                  label="Cơ quan / Tổ chức công tác ngoài trường"
                  placeholder="Nhập tên Trường / Viện / Doanh nghiệp bên ngoài..."
                  {...register('externalOrganization')}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <Input label="ORCID" placeholder="0000-0002-xxxx-xxxx" {...register('orcid')} />
                <Input label="Scopus Author ID" placeholder="VD: 5720xxxxxxx" {...register('scopusId')} />
                <Input label="Web of Science ID" placeholder="VD: A-xxxx-202x" {...register('wosId')} />
                <Input label="Chỉ số h-index" type="number" min="0" placeholder="0" {...register('hIndex')} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Liên kết Google Scholar"
                  placeholder="https://scholar.google.com/..."
                  {...register('googleScholarUrl')}
                />
                <Input
                  label="Số / Thông tin hợp đồng chuyên gia"
                  placeholder="VD: HĐCG-08/2026/VHB-QLKH"
                  {...register('contractInfo')}
                />
              </div>

              {watchedType === 'expert' && (
                <Textarea
                  label="Khai báo xung đột lợi ích"
                  rows={2}
                  placeholder="Ghi chú các đơn vị, nhóm nghiên cứu hoặc đề tài không được xếp chung hội đồng phản biện..."
                  {...register('conflictOfInterestNote')}
                />
              )}
            </div>
          )}

          <FormEvidenceSection
            refModule="M03"
            recordId={editingPerson?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Bằng cấp, Hợp đồng chuyên gia & Minh chứng nhân sự"
          />
        </form>
      </Modal>

      {/* Drawer xem chi tiết & Đính kèm tệp minh chứng trực tiếp (UC04 + UC08) */}
      <Drawer
        open={Boolean(detailPerson)}
        onClose={() => setDetailPerson(null)}
        title={detailPerson ? `${detailPerson.fullName} (${detailPerson.code})` : 'Chi tiết hồ sơ'}
        subtitle="Thông tin chi tiết nhân sự & Tệp minh chứng đính kèm (Bằng cấp, Hợp đồng, Quyết định)"
        footer={
          <div className="flex items-center gap-2">
            {detailPerson && !detailPerson.deletedAt && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={Printer}
                onClick={() => setCvPersonId(detailPerson._id)}
              >
                Lý lịch KH (PDF/Word)
              </Button>
            )}
            {canManageAccountPassword && detailPerson && !detailPerson.deletedAt && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={KeyRound}
                onClick={() => setPasswordResetPerson(detailPerson)}
              >
                Đặt lại mật khẩu
              </Button>
            )}
            {canWrite && detailPerson && !detailPerson.deletedAt && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={Pencil}
                onClick={() => {
                  const target = detailPerson;
                  setDetailPerson(null);
                  openEdit(target);
                }}
              >
                Chỉnh sửa
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setDetailPerson(null)}>
              Đóng
            </Button>
          </div>
        }
      >
        {detailPerson && (
          <div className="space-y-6 text-sm">
            <div className="grid grid-cols-2 gap-3.5 p-4 rounded-xl bg-muted/60 text-xs">
              <div>
                <p className="text-muted-foreground">Phân loại hồ sơ</p>
                <div className="mt-1">
                  <Badge variant={PERSON_TYPE_BADGE[detailPerson.personType]?.variant || 'neutral'}>
                    {PERSON_TYPE_BADGE[detailPerson.personType]?.label || detailPerson.personType}
                  </Badge>
                </div>
              </div>
              <div>
                <p className="text-muted-foreground">Học vị / Ngành &amp; Lớp</p>
                <p className="font-bold text-foreground mt-1">
                  {detailPerson.academicDegree ||
                    [detailPerson.major, detailPerson.studentClass, detailPerson.cohort]
                      .filter(Boolean)
                      .join(' · ') ||
                    '—'}
                </p>
              </div>
              {detailPerson.dateOfBirth && (
                <div>
                  <p className="text-muted-foreground">Ngày sinh</p>
                  <p className="font-semibold text-foreground mt-1">
                    {formatDateVN(detailPerson.dateOfBirth)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-muted-foreground">Đơn vị / Cơ quan</p>
                <p className="font-semibold text-foreground mt-1">
                  {detailPerson.unitId?.name || detailPerson.externalOrganization || '—'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Liên hệ</p>
                <p className="font-medium text-foreground mt-1">
                  {[detailPerson.email, detailPerson.phone].filter(Boolean).join(' · ') || '—'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Ngày cập nhật</p>
                <p className="font-medium mt-1">{formatDateVN(detailPerson.updatedAt)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Nguồn nhân sự</p>
                <p className="font-medium mt-1">
                  {detailPerson.isInternal !== false ? 'Trong trường VHB' : 'Chuyên gia ngoài trường'}
                </p>
              </div>
            </div>

            {detailPerson.personType !== 'student' && (
              <div className="space-y-2 text-xs">
                <h3 className="font-bold text-heading uppercase tracking-wider">
                  Định danh học thuật &amp; Hợp đồng chuyên gia
                </h3>
                <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl border border-border bg-card">
                  <div>
                    <span className="text-muted-foreground">ORCID:</span>{' '}
                    <strong className="font-mono">{detailPerson.orcid || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">h-index:</span>{' '}
                    <strong>{detailPerson.hIndex ?? '—'}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Scopus ID:</span>{' '}
                    <strong className="font-mono">{detailPerson.scopusId || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">WoS ID:</span>{' '}
                    <strong className="font-mono">{detailPerson.wosId || '—'}</strong>
                  </div>
                  {canViewExpertSecrets && (
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Hợp đồng:</span>{' '}
                      <strong>{detailPerson.contractInfo || '—'}</strong>
                    </div>
                  )}
                  {detailPerson.googleScholarUrl && (
                    <div className="col-span-2">
                      <a
                        href={detailPerson.googleScholarUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                      >
                        <span>Mở hồ sơ Google Scholar</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                  {canViewExpertSecrets && detailPerson.conflictOfInterestNote && (
                    <div className="col-span-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 dark:bg-amber-500/15 dark:border-amber-500/35 dark:text-amber-200">
                      <strong>Xung đột lợi ích:</strong> {detailPerson.conflictOfInterestNote}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h3 className="text-xs font-bold text-heading uppercase tracking-wider">
                Tệp minh chứng đính kèm
              </h3>
              <EvidenceManager
                refModule="M03"
                refId={detailPerson._id}
                canEdit={canWrite && !detailPerson.deletedAt}
              />
            </div>
          </div>
        )}
      </Drawer>

      {/* Modal Nhập Excel UC09 */}
      <ScientificCvModal
        open={Boolean(cvPersonId)}
        personId={cvPersonId}
        onClose={() => setCvPersonId(null)}
      />

      <PersonPasswordResetModal
        open={Boolean(passwordResetPerson)}
        person={passwordResetPerson}
        onClose={() => setPasswordResetPerson(null)}
      />

      <ExcelImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Nhập danh sách Nhân sự / Chuyên gia / Sinh viên từ Excel"
        templateEndpoint="/people/excel/template"
        previewEndpoint="/people/excel/preview"
        importEndpoint="/people/excel/import"
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: ['people'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingPerson)}
        onClose={() => setDeletingPerson(null)}
        onConfirm={handleConfirmDelete}
        title="Xóa mềm hồ sơ nhân sự"
        description={`Đánh dấu xóa hồ sơ "${deletingPerson?.fullName}" (${deletingPerson?.code})? Dữ liệu lịch sử và minh chứng vẫn được bảo toàn.`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
