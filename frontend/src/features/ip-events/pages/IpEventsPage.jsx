import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, RotateCcw, Sparkles, Award, CalendarRange } from 'lucide-react';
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
import { formatDateVN } from '../../../lib/formatters.js';
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { ipEventsApi } from '../api/ipEvents.api.js';

const IP_TYPES = [
  { value: 'sang_che', label: 'Bằng độc quyền sáng chế' },
  { value: 'giai_phap_huu_ich', label: 'Giải pháp hữu ích' },
  { value: 'kieu_dang_cong_nghiep', label: 'Kiểu dáng công nghiệp' },
  { value: 'nhan_hieu', label: 'Nhãn hiệu' },
  { value: 'quyen_tac_gia', label: 'Quyền tác giả / Phần mềm' },
];

const IP_STATUS_OPTIONS = [
  { value: 'da_nop_don', label: 'Đã nộp đơn' },
  { value: 'chap_nhan_hop_le', label: 'Chấp nhận đơn hợp lệ' },
  { value: 'tham_dinh_noi_dung', label: 'Đang thẩm định nội dung' },
  { value: 'da_cap_bang', label: 'Đã cấp văn bằng' },
  { value: 'tu_choi_huy', label: 'Từ chối / Hủy' },
];

const EVENT_TYPES = [
  { value: 'trien_lam', label: 'Triển lãm KHCN' },
  { value: 'hoi_thao', label: 'Hội thảo khoa học' },
  { value: 'hoi_nghi', label: 'Hội nghị chuyên đề' },
  { value: 'toa_dam', label: 'Tọa đàm học thuật' },
];

const EVENT_STATUS_OPTIONS = [
  { value: 'ke_hoach', label: 'Theo kế hoạch' },
  { value: 'dang_dien_ra', label: 'Đang diễn ra' },
  { value: 'da_ket_thuc', label: 'Đã kết thúc' },
  { value: 'huy_bo', label: 'Hủy bỏ' },
];

const emptyIpForm = () => ({
  code: '',
  name: '',
  ipType: 'quyen_tac_gia',
  applicationNumber: '',
  certificateNumber: '',
  filingDate: '',
  grantDate: '',
  publishYear: String(new Date().getFullYear()),
  ownerName: 'Trường Đại học Victoria Hòa Bình',
  unitId: '',
  authors: [],
  status: 'da_nop_don',
  summary: '',
});

const emptyEventForm = () => ({
  code: '',
  name: '',
  eventType: 'trien_lam',
  level: 'Cấp Trường',
  organizer: 'Trường Đại học Victoria Hòa Bình',
  unitId: '',
  eventYear: String(new Date().getFullYear()),
  startDate: '',
  endDate: '',
  location: '',
  participants: [],
  exhibitedProducts: '',
  status: 'da_ket_thuc',
  summary: '',
});

export default function IpEventsPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const isAdmin = useAuthStore((s) => s.isAdmin());
  const canWrite = useAuthStore((s) => s.canWriteRecords());
  const canFilterByUnit = useAuthStore((s) => s.canFilterByUnit());
  const canExport = useAuthStore((s) => s.canExportReports());
  const isLecturer = user?.role === 'lecturer';
  const isFacultyLeader = user?.role === 'faculty_leader';

  const [tab, setTab] = useUrlState('tab', 'assets');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword, 500);
  const [subTypeFilter, setSubTypeFilter] = useUrlState('type', '');
  const [unitFilter, setUnitFilter] = useUrlState('unit', '');
  const [contributorGroup, setContributorGroup] = useUrlState('actor', '');
  const [viewScope, setViewScope] = useUrlState('scope', 'faculty');
  const [sortBy, setSortBy] = useUrlState('sort', 'year_desc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  const [ipModalOpen, setIpModalOpen] = useState(false);
  const [editingIp, setEditingIp] = useState(null);
  const [ipForm, setIpForm] = useState(emptyIpForm);

  const [evModalOpen, setEvModalOpen] = useState(false);
  const [editingEv, setEditingEv] = useState(null);
  const [evForm, setEvForm] = useState(emptyEventForm);

  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [detailTarget, setDetailTarget] = useState(null);
  const [deletingTarget, setDeletingTarget] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingFiles, setPendingFiles] = useState([]);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all-active'],
    queryFn: () => catalogsApi.listUnits({ all: 'true', activeOnly: 'true' }),
  });

  const assetsQuery = useQuery({
    queryKey: [
      'ip-assets',
      {
        page,
        limit,
        keyword: debouncedKw,
        ipType: subTypeFilter,
        unitId: unitFilter,
        contributorGroup,
        viewScope: isLecturer ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    enabled: tab === 'assets',
    queryFn: () =>
      ipEventsApi.listAssets({
        page,
        limit,
        keyword: debouncedKw,
        ipType: subTypeFilter || undefined,
        unitId: unitFilter || undefined,
        contributorGroup: contributorGroup || undefined,
        viewScope: isLecturer && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const eventsQuery = useQuery({
    queryKey: [
      'sci-events',
      {
        page,
        limit,
        keyword: debouncedKw,
        eventType: subTypeFilter,
        unitId: unitFilter,
        contributorGroup,
        viewScope: isLecturer ? viewScope : '',
        sortBy,
        includeDeleted,
      },
    ],
    enabled: tab === 'events',
    queryFn: () =>
      ipEventsApi.listEvents({
        page,
        limit,
        keyword: debouncedKw,
        eventType: subTypeFilter || undefined,
        unitId: unitFilter || undefined,
        contributorGroup: contributorGroup || undefined,
        viewScope: isLecturer && viewScope === 'mine' ? 'mine' : undefined,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const units = unitsQuery.data?.data || [];
  const unitOptions = units.map((u) => ({ value: u._id, label: `${u.code} – ${u.name}` }));

  // ==== IP Assets handlers ====
  const suggestIpCode = async (uId = ipForm.unitId) => {
    try {
      const u = units.find((x) => x._id === uId);
      const res = await ipEventsApi.suggestAssetCode({ unitCode: u?.code || '' });
      if (res?.data?.code) setIpForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreateIp = async () => {
    setEditingIp(null);
    setPendingFiles([]);
    setFieldErrors({});
    setIpForm(emptyIpForm());
    setIpModalOpen(true);
    await suggestIpCode('');
  };

  const openEditIp = (row) => {
    setEditingIp(row);
    setPendingFiles([]);
    setFieldErrors({});
    setIpForm({
      code: row.code || '',
      name: row.name || '',
      ipType: row.ipType || 'quyen_tac_gia',
      applicationNumber: row.applicationNumber || '',
      certificateNumber: row.certificateNumber || '',
      filingDate: row.filingDate ? String(row.filingDate).slice(0, 10) : '',
      grantDate: row.grantDate ? String(row.grantDate).slice(0, 10) : '',
      publishYear: String(row.publishYear || new Date().getFullYear()),
      ownerName: row.ownerName || 'Trường Đại học Victoria Hòa Bình',
      unitId: row.unitId?._id || row.unitId || '',
      authors: row.authors || [],
      status: row.status || 'da_nop_don',
      summary: row.summary || '',
    });
    setIpModalOpen(true);
  };

  const saveIp = async (e) => {
    e?.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        ...ipForm,
        publishYear: Number(ipForm.publishYear),
        unitId: ipForm.unitId || null,
      };
      const res = editingIp
        ? await ipEventsApi.updateAsset(editingIp._id, { ...payload, expectedUpdatedAt: editingIp.updatedAt })
        : await ipEventsApi.createAsset(payload);
      if (!editingIp && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M08_IP', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setIpModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['ip-assets'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      if (err.errors) setFieldErrors(err.errors);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  // ==== Events handlers ====
  const suggestEvCode = async (uId = evForm.unitId) => {
    try {
      const u = units.find((x) => x._id === uId);
      const res = await ipEventsApi.suggestEventCode({ unitCode: u?.code || '' });
      if (res?.data?.code) setEvForm((p) => ({ ...p, code: res.data.code }));
    } catch {
      // ignore
    }
  };

  const openCreateEv = async () => {
    setEditingEv(null);
    setPendingFiles([]);
    setFieldErrors({});
    setEvForm(emptyEventForm());
    setEvModalOpen(true);
    await suggestEvCode('');
  };

  const openEditEv = (row) => {
    setEditingEv(row);
    setPendingFiles([]);
    setFieldErrors({});
    setEvForm({
      code: row.code || '',
      name: row.name || '',
      eventType: row.eventType || 'trien_lam',
      level: row.level || 'Cấp Trường',
      organizer: row.organizer || '',
      unitId: row.unitId?._id || row.unitId || '',
      eventYear: String(row.eventYear || new Date().getFullYear()),
      startDate: row.startDate ? String(row.startDate).slice(0, 10) : '',
      endDate: row.endDate ? String(row.endDate).slice(0, 10) : '',
      location: row.location || '',
      participants: row.participants || [],
      exhibitedProducts: row.exhibitedProducts || '',
      status: row.status || 'da_ket_thuc',
      summary: row.summary || '',
    });
    setEvModalOpen(true);
  };

  const saveEv = async (e) => {
    e?.preventDefault();
    setFieldErrors({});
    setSaving(true);
    try {
      const payload = {
        ...evForm,
        eventYear: Number(evForm.eventYear),
        unitId: evForm.unitId || null,
      };
      const res = editingEv
        ? await ipEventsApi.updateEvent(editingEv._id, { ...payload, expectedUpdatedAt: editingEv.updatedAt })
        : await ipEventsApi.createEvent(payload);
      if (!editingEv && res?.data?._id && pendingFiles.length > 0) {
        await uploadPendingEvidenceFiles('M08_EVENT', res.data._id, pendingFiles);
      }
      setPendingFiles([]);
      toast.success(res.message);
      setEvModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['sci-events'] });
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      if (err.errors) setFieldErrors(err.errors);
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    try {
      if (deletingTarget.kind === 'ip') {
        await ipEventsApi.deleteAsset(deletingTarget.row._id);
        queryClient.invalidateQueries({ queryKey: ['ip-assets'] });
      } else {
        await ipEventsApi.deleteEvent(deletingTarget.row._id);
        queryClient.invalidateQueries({ queryKey: ['sci-events'] });
      }
      toast.success('Đã đánh dấu xóa hồ sơ.');
      setDeletingTarget(null);
      queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (kind, row) => {
    try {
      if (kind === 'ip') {
        await ipEventsApi.restoreAsset(row._id);
        queryClient.invalidateQueries({ queryKey: ['ip-assets'] });
      } else {
        await ipEventsApi.restoreEvent(row._id);
        queryClient.invalidateQueries({ queryKey: ['sci-events'] });
      }
      toast.success('Đã khôi phục hồ sơ.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const ipColumns = [
    {
      key: 'code',
      header: 'Mã SHTT',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Tên Sáng chế / Tài sản SHTT',
      render: (r) => (
        <div className="max-w-md">
          <p className="font-semibold text-heading line-clamp-2">{r.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tác giả: <strong>{(r.authors || []).map((a) => a.fullName).join(', ') || '—'}</strong>
          </p>
        </div>
      ),
    },
    {
      key: 'ipType',
      header: 'Loại & Văn bằng',
      render: (r) => (
        <div className="text-xs space-y-0.5">
          <Badge variant="indigo">{IP_TYPES.find((o) => o.value === r.ipType)?.label || r.ipType}</Badge>
          <p className="text-muted-foreground font-mono">
            {r.certificateNumber ? `VB: ${r.certificateNumber}` : r.applicationNumber ? `Đơn: ${r.applicationNumber}` : ''}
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
                    <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestore('ip', r)}>
                      Khôi phục
                    </Button>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditIp(r)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget({ kind: 'ip', row: r })}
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

  const eventColumns = [
    {
      key: 'code',
      header: 'Mã sự kiện',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Tên Triển lãm / Hội thảo',
      render: (r) => (
        <div className="max-w-md">
          <p className="font-semibold text-heading line-clamp-2">{r.name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {r.organizer} {r.location ? `· ${r.location}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'eventType',
      header: 'Loại & Cấp',
      render: (r) => (
        <div className="text-xs">
          <Badge variant="indigo">{EVENT_TYPES.find((o) => o.value === r.eventType)?.label || r.eventType}</Badge>
          <p className="text-muted-foreground mt-0.5">{r.level}</p>
        </div>
      ),
    },
    {
      key: 'eventYear',
      header: 'Thời gian',
      align: 'center',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono font-bold">{r.eventYear}</p>
          {r.startDate && <p className="text-muted-foreground">{formatDateVN(r.startDate)}</p>}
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
                    <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestore('event', r)}>
                      Khôi phục
                    </Button>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditEv(r)}
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget({ kind: 'event', row: r })}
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

  const activeQuery = tab === 'assets' ? assetsQuery : eventsQuery;

  return (
    <div className="space-y-3 sm:space-y-4">
      <PageHeader
        code="M08 · F05 · F06"
        title={
          isLecturer
            ? 'Sở hữu Trí tuệ & Sự kiện KHCN tham gia'
            : isFacultyLeader
              ? `Sở hữu Trí tuệ & Hội thảo – ${user?.unit?.name || 'Cấp Khoa'}`
              : 'Sở hữu Trí tuệ & Triển lãm KHCN'
        }
        description="Quản lý đơn đăng ký và văn bằng sáng chế, giải pháp hữu ích, bản quyền phần mềm (Form F05) cùng các sự kiện triển lãm, hội thảo và sản phẩm trưng bày (Form F06)."
        actions={
          <>
            <ExcelActionBar
              reportScope="M08"
              reportUnitId={canFilterByUnit ? unitFilter : user?.unit?._id || ''}
              onImportClick={canWrite ? () => setImportOpen(true) : undefined}
              onExportClick={
                canExport
                  ? () => {
                      const effectiveUnit = canFilterByUnit ? unitFilter : user?.unit?._id || '';
                      const url =
                        tab === 'assets'
                          ? ipEventsApi.buildAssetsExportUrl({ keyword: debouncedKw, ipType: subTypeFilter, unitId: effectiveUnit })
                          : ipEventsApi.buildEventsExportUrl({ keyword: debouncedKw, eventType: subTypeFilter, unitId: effectiveUnit });
                      window.open(url, '_blank');
                    }
                  : undefined
              }
            />
            {canWrite && (
              <Button leftIcon={Plus} onClick={tab === 'assets' ? openCreateIp : openCreateEv}>
                {tab === 'assets' ? 'Thêm hồ sơ SHTT' : 'Thêm Triển lãm / Hội thảo'}
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-xl bg-muted">
          <button
            type="button"
            onClick={() => {
              setTab('assets');
              setSubTypeFilter('');
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              tab === 'assets' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Award className="w-4 h-4 shrink-0" />
            <span>Văn bằng Sở hữu Trí tuệ (Form F05)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('events');
              setSubTypeFilter('');
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              tab === 'events' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <CalendarRange className="w-4 h-4 shrink-0" />
            <span>Triển lãm &amp; Hội thảo KHCN (Form F06)</span>
          </button>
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
        searchPlaceholder={
          tab === 'assets'
            ? 'Tìm theo mã, tên tài sản SHTT, tác giả (không dấu), số đơn hoặc số văn bằng...'
            : 'Tìm theo mã, tên triển lãm/hội thảo, đơn vị tổ chức hoặc địa điểm...'
        }
        hasActiveFilters={Boolean(
          subTypeFilter || unitFilter || contributorGroup || (isLecturer && viewScope === 'mine')
        )}
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'year_desc', label: 'Năm: Mới → Cũ' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
          { value: 'code_asc', label: 'Mã hồ sơ (A → Z)' },
        ]}
        onReset={() => {
          setKeyword('');
          setSubTypeFilter('');
          setUnitFilter('');
          setContributorGroup('');
          setViewScope('faculty');
          setSortBy('year_desc');
          setPage(1);
        }}
        filters={[
          {
            key: 'contributorGroup',
            label: 'Đối tượng thực hiện',
            placeholder: isFacultyLeader || isLecturer ? 'Tất cả trong Khoa' : 'Tất cả (GV & SV)',
            value: contributorGroup,
            onChange: (v) => {
              setContributorGroup(v);
              setPage(1);
            },
            options: [
              { value: 'lecturer', label: 'Giảng viên thực hiện' },
              { value: 'student', label: 'Có Sinh viên tham gia' },
            ],
          },
          ...(isLecturer
            ? [
                {
                  key: 'viewScope',
                  label: 'Phạm vi hiển thị',
                  placeholder: 'Tất cả trong Khoa',
                  value: viewScope === 'mine' ? 'mine' : '',
                  onChange: (v) => {
                    setViewScope(v || 'faculty');
                    setPage(1);
                  },
                  options: [{ value: 'mine', label: 'Hồ sơ tôi tham gia' }],
                },
              ]
            : []),
          {
            key: 'subType',
            placeholder: tab === 'assets' ? 'Tất cả loại SHTT' : 'Tất cả loại sự kiện',
            value: subTypeFilter,
            onChange: (v) => {
              setSubTypeFilter(v);
              setPage(1);
            },
            options: tab === 'assets' ? IP_TYPES : EVENT_TYPES,
          },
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
        ]}
      />

      <DataTable
        columns={tab === 'assets' ? ipColumns : eventColumns}
        data={activeQuery.data?.data || []}
        loading={activeQuery.isLoading}
        onRowClick={(row) => setDetailTarget({ kind: tab === 'assets' ? 'ip' : 'event', row })}
        onResetFilters={() => {
          setKeyword('');
          setSubTypeFilter('');
          setUnitFilter('');
        }}
        pagination={{
          page: activeQuery.data?.meta?.page || page,
          limit: activeQuery.data?.meta?.limit || limit,
          total: activeQuery.data?.meta?.total || 0,
          onPageChange: setPage,
          onLimitChange: (l) => {
            setLimit(l);
            setPage(1);
          },
        }}
      />

      {/* Modal Form F05 (SHTT) */}
      <Modal
        open={ipModalOpen}
        onClose={() => setIpModalOpen(false)}
        title={editingIp ? `Cập nhật SHTT: ${editingIp.code}` : 'Thêm mới Hồ sơ Sở hữu Trí tuệ (Form F05)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setIpModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={saveIp}>
              Lưu hồ sơ SHTT (F05)
            </Button>
          </>
        }
      >
        <form onSubmit={saveIp} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Loại tài sản SHTT"
              required
              value={ipForm.ipType}
              onChange={(e) => setIpForm((p) => ({ ...p, ipType: e.target.value }))}
              options={IP_TYPES}
            />
            <Input
              label="Mã hồ sơ SHTT"
              required
              value={ipForm.code}
              error={fieldErrors.code}
              onChange={(e) => setIpForm((p) => ({ ...p, code: e.target.value }))}
              rightAddon={
                <button
                  type="button"
                  onClick={() => suggestIpCode()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft hover:bg-primary/20 text-primary text-[11px] font-semibold"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Gợi ý</span>
                </button>
              }
            />
            <Input
              label="Năm nộp / cấp"
              type="number"
              required
              value={ipForm.publishYear}
              onChange={(e) => setIpForm((p) => ({ ...p, publishYear: e.target.value }))}
            />
            <Select
              label="Trạng thái đơn / bằng"
              value={ipForm.status}
              onChange={(e) => setIpForm((p) => ({ ...p, status: e.target.value }))}
              options={IP_STATUS_OPTIONS}
            />
          </div>

          <Input
            label="Tên Sáng chế / Giải pháp / Phần mềm / Nhãn hiệu"
            required
            value={ipForm.name}
            error={fieldErrors.name}
            onChange={(e) => setIpForm((p) => ({ ...p, name: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Số đơn đăng ký"
              value={ipForm.applicationNumber}
              onChange={(e) => setIpForm((p) => ({ ...p, applicationNumber: e.target.value }))}
            />
            <Input
              label="Số văn bằng / GCN"
              value={ipForm.certificateNumber}
              onChange={(e) => setIpForm((p) => ({ ...p, certificateNumber: e.target.value }))}
            />
            <Input
              label="Ngày nộp đơn"
              type="date"
              value={ipForm.filingDate}
              onChange={(e) => setIpForm((p) => ({ ...p, filingDate: e.target.value }))}
            />
            <Input
              label="Ngày cấp bằng"
              type="date"
              value={ipForm.grantDate}
              error={fieldErrors.grantDate}
              onChange={(e) => setIpForm((p) => ({ ...p, grantDate: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Chủ sở hữu văn bằng"
              value={ipForm.ownerName}
              onChange={(e) => setIpForm((p) => ({ ...p, ownerName: e.target.value }))}
            />
            <Select
              label="Đơn vị trực thuộc VHB"
              placeholder="-- Chọn Khoa / Viện --"
              value={ipForm.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setIpForm((p) => ({ ...p, unitId: uId }));
                if (!editingIp) suggestIpCode(uId);
              }}
              options={unitOptions}
            />
          </div>

          <PersonSnapshotPicker
            label="Nhóm tác giả Sáng chế / SHTT"
            items={ipForm.authors}
            onChange={(authors) => setIpForm((p) => ({ ...p, authors }))}
            roleOptions={[
              { value: 'tac_gia_chinh', label: 'Tác giả chính' },
              { value: 'dong_tac_gia', label: 'Đồng tác giả' },
            ]}
            defaultRole="tac_gia_chinh"
            error={fieldErrors.authors}
          />

          <Textarea
            label="Tóm tắt giải pháp kỹ thuật / phạm vi bảo hộ"
            rows={2}
            value={ipForm.summary}
            onChange={(e) => setIpForm((p) => ({ ...p, summary: e.target.value }))}
          />

          <FormEvidenceSection
            refModule="M08_IP"
            recordId={editingIp?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Văn bằng SHTT, Đơn đăng ký & Mô tả sáng chế/bản quyền (UC08)"
          />
        </form>
      </Modal>

      {/* Modal Form F06 (Triển lãm & Hội thảo) */}
      <Modal
        open={evModalOpen}
        onClose={() => setEvModalOpen(false)}
        title={editingEv ? `Cập nhật sự kiện: ${editingEv.code}` : 'Thêm mới Triển lãm / Hội thảo KHCN (Form F06)'}
        size="xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEvModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={saving} onClick={saveEv}>
              Lưu sự kiện (F06)
            </Button>
          </>
        }
      >
        <form onSubmit={saveEv} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Select
              label="Loại hình sự kiện"
              value={evForm.eventType}
              onChange={(e) => setEvForm((p) => ({ ...p, eventType: e.target.value }))}
              options={EVENT_TYPES}
            />
            <Input
              label="Mã sự kiện"
              required
              value={evForm.code}
              error={fieldErrors.code}
              onChange={(e) => setEvForm((p) => ({ ...p, code: e.target.value }))}
              rightAddon={
                <button
                  type="button"
                  onClick={() => suggestEvCode()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft hover:bg-primary/20 text-primary text-[11px] font-semibold"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Gợi ý</span>
                </button>
              }
            />
            <Select
              label="Cấp tổ chức"
              value={evForm.level}
              onChange={(e) => setEvForm((p) => ({ ...p, level: e.target.value }))}
              options={[
                { value: 'Cấp Khoa', label: 'Cấp Khoa' },
                { value: 'Cấp Trường', label: 'Cấp Trường' },
                { value: 'Cấp Bộ / Tỉnh / Thành phố', label: 'Cấp Bộ / Tỉnh / Thành phố' },
                { value: 'Cấp Quốc gia', label: 'Cấp Quốc gia' },
                { value: 'Quốc tế', label: 'Quốc tế' },
              ]}
            />
            <Select
              label="Trạng thái"
              value={evForm.status}
              onChange={(e) => setEvForm((p) => ({ ...p, status: e.target.value }))}
              options={EVENT_STATUS_OPTIONS}
            />
          </div>

          <Input
            label="Tên Triển lãm / Hội thảo khoa học"
            required
            value={evForm.name}
            error={fieldErrors.name}
            onChange={(e) => setEvForm((p) => ({ ...p, name: e.target.value }))}
          />

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Đơn vị tổ chức"
              value={evForm.organizer}
              onChange={(e) => setEvForm((p) => ({ ...p, organizer: e.target.value }))}
            />
            <Select
              label="Đơn vị VHB chủ trì"
              placeholder="-- Chọn Khoa / Viện --"
              value={evForm.unitId}
              onChange={(e) => {
                const uId = e.target.value;
                setEvForm((p) => ({ ...p, unitId: uId }));
                if (!editingEv) suggestEvCode(uId);
              }}
              options={unitOptions}
            />
            <Input
              label="Từ ngày"
              type="date"
              value={evForm.startDate}
              onChange={(e) => setEvForm((p) => ({ ...p, startDate: e.target.value }))}
            />
            <Input
              label="Đến ngày"
              type="date"
              value={evForm.endDate}
              error={fieldErrors.endDate}
              onChange={(e) => setEvForm((p) => ({ ...p, endDate: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <Input
              label="Năm tổ chức"
              type="number"
              required
              value={evForm.eventYear}
              onChange={(e) => setEvForm((p) => ({ ...p, eventYear: e.target.value }))}
            />
            <div className="sm:col-span-3">
              <Input
                label="Địa điểm tổ chức"
                value={evForm.location}
                onChange={(e) => setEvForm((p) => ({ ...p, location: e.target.value }))}
              />
            </div>
          </div>

          <PersonSnapshotPicker
            label="Nhân sự tham gia / Ban tổ chức / Tác giả trưng bày"
            items={evForm.participants}
            onChange={(participants) => setEvForm((p) => ({ ...p, participants }))}
            roleOptions={[
              { value: 'truong_ban_to_chuc', label: 'Trưởng Ban tổ chức' },
              { value: 'bao_cao_vien', label: 'Báo cáo viên' },
              { value: 'tac_gia_trung_bay', label: 'Tác giả sản phẩm trưng bày' },
              { value: 'thanh_vien_tham_gia', label: 'Thành viên tham dự' },
            ]}
            defaultRole="tac_gia_trung_bay"
          />

          <Textarea
            label="Danh mục sản phẩm KHCN trưng bày / Kết quả nổi bật (F06)"
            rows={2}
            value={evForm.exhibitedProducts}
            onChange={(e) => setEvForm((p) => ({ ...p, exhibitedProducts: e.target.value }))}
            placeholder="Liệt kê các mô hình, phần mềm, thiết bị hoặc ấn phẩm trưng bày..."
          />

          <FormEvidenceSection
            refModule="M08_EVENT"
            recordId={editingEv?._id}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
            canEdit={canWrite}
            title="Hình ảnh/Video Triển lãm, Giấy chứng nhận & Kỷ yếu sự kiện (UC08)"
          />
        </form>
      </Modal>

      {/* Drawer xem chi tiết & Minh chứng UC08 */}
      <Drawer
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `${detailTarget.row.code} – Chi tiết hồ sơ` : 'Chi tiết'}
        subtitle={detailTarget?.kind === 'ip' ? 'Văn bằng Sở hữu Trí tuệ (F05)' : 'Triển lãm & Hội thảo KHCN (F06)'}
      >
        {detailTarget && (
          <div className="space-y-5 text-xs">
            <div>
              <StatusBadge status={detailTarget.row.status} />
              <h3 className="text-sm font-bold text-heading mt-2">{detailTarget.row.name}</h3>
            </div>

            {detailTarget.kind === 'ip' ? (
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/60">
                <div>
                  <span className="text-muted-foreground">Số đơn:</span>{' '}
                  <strong className="font-mono">{detailTarget.row.applicationNumber || '—'}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Số văn bằng:</span>{' '}
                  <strong className="font-mono">{detailTarget.row.certificateNumber || '—'}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Ngày nộp:</span>{' '}
                  <strong>{formatDateVN(detailTarget.row.filingDate)}</strong>
                </div>
                <div>
                  <span className="text-muted-foreground">Ngày cấp:</span>{' '}
                  <strong>{formatDateVN(detailTarget.row.grantDate)}</strong>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground">Chủ sở hữu:</span>{' '}
                  <strong>{detailTarget.row.ownerName}</strong>
                </div>
              </div>
            ) : (
              <div className="space-y-2 p-3.5 rounded-xl bg-muted/60">
                <p>
                  <span className="text-muted-foreground">Đơn vị tổ chức:</span>{' '}
                  <strong>{detailTarget.row.organizer}</strong> ({detailTarget.row.level})
                </p>
                <p>
                  <span className="text-muted-foreground">Địa điểm:</span>{' '}
                  <strong>{detailTarget.row.location || '—'}</strong>
                </p>
                {detailTarget.row.exhibitedProducts && (
                  <p>
                    <span className="text-muted-foreground">Sản phẩm trưng bày:</span>{' '}
                    <strong>{detailTarget.row.exhibitedProducts}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-bold text-heading uppercase">Tệp văn bằng / Minh chứng đính kèm (UC08)</h4>
              <EvidenceManager
                refModule={detailTarget.kind === 'ip' ? 'M08_IP' : 'M08_EVENT'}
                refId={detailTarget.row._id}
                canEdit={canWrite && !detailTarget.row.deletedAt}
              />
            </div>
          </div>
        )}
      </Drawer>

      <ExcelImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={
          tab === 'assets'
            ? 'Nhập danh sách Sở hữu Trí tuệ từ Excel (UC09)'
            : 'Nhập danh sách Triển lãm & Hội thảo từ Excel (UC09)'
        }
        templateEndpoint={
          tab === 'assets' ? '/ip-events/assets/excel/template' : '/ip-events/events/excel/template'
        }
        previewEndpoint={
          tab === 'assets' ? '/ip-events/assets/excel/preview' : '/ip-events/events/excel/preview'
        }
        importEndpoint={
          tab === 'assets' ? '/ip-events/assets/excel/import' : '/ip-events/events/excel/import'
        }
        onImported={() => {
          queryClient.invalidateQueries({ queryKey: [tab === 'assets' ? 'ip-assets' : 'sci-events'] });
          queryClient.invalidateQueries({ queryKey: ['system', 'dashboard'] });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Xóa mềm hồ sơ M08"
        description={`Đánh dấu xóa "${deletingTarget?.row?.name}" (${deletingTarget?.row?.code})?`}
        confirmText="Đánh dấu xóa"
      />
    </div>
  );
}
