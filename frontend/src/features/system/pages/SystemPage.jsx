import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Activity,
  Plus,
  KeyRound,
  Pencil,
  Trash2,
  RotateCcw,
  Settings2,
  ShieldCheck,
  History,
  HardDrive,
  Database,
  Cloud,
  Clock,
  Download,
  Play,
  RefreshCw,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Drawer,
  Input,
  Modal,
  PageHeader,
  PasswordInput,
  SearchFilterBar,
  Select,
  StatusBadge,
} from '../../../components/index.js';
import { ROLES, ROLE_LABELS } from '../../../config/permissions.js';
import { useDebounce } from '../../../hooks/useDebounce.js';
import { useUrlState } from '../../../hooks/useUrlState.js';
import {
  formatAuditActionLabel,
  formatAuditTargetCode,
  formatDateTimeVN,
  formatFileSize,
  formatModuleLabel,
  sanitizeUserFacingText,
} from '../../../lib/formatters.js';
import { normalizeVietnamese } from '../../../lib/vietnamese.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../../catalogs/api/catalogs.api.js';
import { peopleApi } from '../../people/api/people.api.js';
import { systemAdminApi } from '../api/systemAdmin.api.js';
import {
  SystemHealthMonitorPanel,
  SystemSettingsPanel,
} from '../components/SystemSettingsAndHealthPanels.jsx';

const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }));

const userFormSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .regex(/^[a-zA-Z0-9._-]+$/, 'Chỉ gồm chữ không dấu, số và dấu . _ -'),
  password: z.string().optional(),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên'),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Địa chỉ Email không hợp lệ')
    .optional(),
  role: z.enum(Object.values(ROLES)),
  unitId: z.string().optional(),
  personId: z.string().optional(),
  isActive: z.boolean().default(true),
});

export default function SystemPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useUrlState('tab', 'users');

  // Users state
  const [userKw, setUserKw] = useUrlState('q', '');
  const debouncedUserKw = useDebounce(userKw);
  const [roleFilter, setRoleFilter] = useUrlState('role', '');
  const [userSortBy, setUserSortBy] = useUrlState('sort', 'newest');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [userPage, setUserPage] = useUrlState('page', 1);
  const [userLimit, setUserLimit] = useUrlState('limit', 20);

  const [editingUser, setEditingUser] = useState(null);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [resetUser, setResetUser] = useState(null);
  const [newResetPw, setNewResetPw] = useState('');
  const [resetting, setResetting] = useState(false);
  const [deletingUser, setDeletingUser] = useState(null);

  // Audit logs state
  const [auditKw, setAuditKw] = useState('');
  const debouncedAuditKw = useDebounce(auditKw);
  const [auditModule, setAuditModule] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditLimit, setAuditLimit] = useState(20);
  const [selectedLog, setSelectedLog] = useState(null);

  // Storage & Long-term Backup state
  const [storageKw, setStorageKw] = useState('');
  const debouncedStorageKw = useDebounce(storageKw, 500);
  const [storagePage, setStoragePage] = useState(1);
  const [storageLimit, setStorageLimit] = useState(20);
  const [cleaningOrphans, setCleaningOrphans] = useState(false);
  const [trimmingLogs, setTrimmingLogs] = useState(false);
  const [runningBackup, setRunningBackup] = useState(false);
  const [restoreConfirmFile, setRestoreConfirmFile] = useState('');
  const [restoringBackup, setRestoringBackup] = useState(false);
  const backupUploadRef = useRef(null);

  // Bulk Provision Accounts modal state
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provPersonType, setProvPersonType] = useState('lecturer');
  const [provUnitId, setProvUnitId] = useState('');
  const [provCohort, setProvCohort] = useState('');
  const [provDefaultPw, setProvDefaultPw] = useState('Vhb@12345');
  const [provPreview, setProvPreview] = useState(null);
  const [provisioning, setProvisioning] = useState(false);

  const unitsQuery = useQuery({
    queryKey: ['units', 'all'],
    queryFn: () => catalogsApi.listUnits({ all: 'true' }),
  });

  const peopleLookupQuery = useQuery({
    queryKey: ['people', 'lookup-for-users'],
    enabled: userModalOpen,
    queryFn: () => peopleApi.list({ page: 1, limit: 100 }),
  });

  const usersQuery = useQuery({
    queryKey: ['system', 'users', { page: userPage, limit: userLimit, keyword: debouncedUserKw, role: roleFilter, sortBy: userSortBy, includeDeleted }],
    enabled: activeTab === 'users',
    queryFn: () =>
      systemAdminApi.listUsers({
        page: userPage,
        limit: userLimit,
        keyword: debouncedUserKw,
        role: roleFilter || undefined,
        sortBy: userSortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const auditsQuery = useQuery({
    queryKey: ['system', 'audit-logs', { page: auditPage, limit: auditLimit, keyword: debouncedAuditKw, module: auditModule, action: auditAction }],
    enabled: activeTab === 'audits',
    queryFn: () =>
      systemAdminApi.listAuditLogs({
        page: auditPage,
        limit: auditLimit,
        keyword: debouncedAuditKw,
        module: auditModule || undefined,
        action: auditAction || undefined,
      }),
  });

  const storageQuery = useQuery({
    queryKey: ['system', 'storage-overview'],
    enabled: activeTab === 'storage',
    queryFn: () => systemAdminApi.getStorageOverview(),
  });

  const handleCleanupOrphans = async () => {
    setCleaningOrphans(true);
    try {
      const res = await systemAdminApi.cleanupOrphanFiles();
      toast.success(res.message);
      storageQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['system', 'audit-logs'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCleaningOrphans(false);
    }
  };

  const handleTrimRoutineLogs = async () => {
    setTrimmingLogs(true);
    try {
      const res = await systemAdminApi.trimRoutineAuthLogs(365);
      toast.success(res.message);
      storageQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['system', 'audit-logs'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setTrimmingLogs(false);
    }
  };

  const handleRunBackupNow = async () => {
    setRunningBackup(true);
    try {
      const res = await systemAdminApi.runServerBackupNow();
      toast.success(res.message);
      storageQuery.refetch();
      queryClient.invalidateQueries({ queryKey: ['system', 'audit-logs'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRunningBackup(false);
    }
  };

  const handleConfirmRestoreSaved = async () => {
    if (!restoreConfirmFile) return;
    setRestoringBackup(true);
    try {
      const res = await systemAdminApi.restoreSavedBackup(restoreConfirmFile);
      toast.success(res.message, 'Khôi phục CSDL thành công');
      setRestoreConfirmFile('');
      queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRestoringBackup(false);
    }
  };

  const handleUploadRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoringBackup(true);
    try {
      const res = await systemAdminApi.restoreUploadedBackup(file);
      toast.success(res.message, 'Khôi phục từ tệp tải lên thành công');
      queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRestoringBackup(false);
    }
  };

  const handleRunProvision = async (dryRun = true) => {
    setProvisioning(true);
    try {
      const res = await systemAdminApi.bulkProvisionUsers({
        personType: provPersonType,
        unitId: provUnitId || '',
        cohort: provPersonType === 'student' ? provCohort.trim() : '',
        defaultPassword: provDefaultPw,
        dryRun,
      });
      if (dryRun) {
        setProvPreview(res.data);
        toast.info(res.message);
      } else {
        toast.success(res.message, 'Cấp phát tài khoản hàng loạt');
        setProvPreview(null);
        setProvisionOpen(false);
        queryClient.invalidateQueries({ queryKey: ['system'] });
      }
    } catch (err) {
      toast.error(err.message);
    } finally {
      setProvisioning(false);
    }
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      username: '',
      password: '',
      fullName: '',
      email: '',
      role: ROLES.STAFF,
      unitId: '',
      personId: '',
      isActive: true,
    },
  });

  const openCreateUser = () => {
    setEditingUser(null);
    reset({
      username: '',
      password: '',
      fullName: '',
      email: '',
      role: ROLES.STAFF,
      unitId: '',
      personId: '',
      isActive: true,
    });
    setUserModalOpen(true);
  };

  const openEditUser = (row) => {
    setEditingUser(row);
    reset({
      username: row.username,
      password: '',
      fullName: row.fullName,
      email: row.email || '',
      role: row.role,
      unitId: row.unitId?._id || row.unitId || '',
      personId: row.personId?._id || row.personId || '',
      isActive: row.isActive,
    });
    setUserModalOpen(true);
  };

  const onSaveUser = async (values) => {
    try {
      if (!editingUser && (!values.password || values.password.length < 6)) {
        setError('password', { message: 'Mật khẩu tối thiểu 6 ký tự khi tạo mới' });
        return;
      }

      if (editingUser) {
        await systemAdminApi.updateUser(editingUser._id, {
          fullName: values.fullName,
          email: values.email || '',
          role: values.role,
          unitId: values.unitId || null,
          personId: values.personId || null,
          isActive: values.isActive,
        });
        toast.success('Đã cập nhật tài khoản.');
      } else {
        await systemAdminApi.createUser({
          ...values,
          email: values.email || '',
          unitId: values.unitId || null,
          personId: values.personId || null,
        });
        toast.success('Đã tạo tài khoản mới.');
      }
      setUserModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleResetPassword = async () => {
    if (!resetUser || newResetPw.length < 6) {
      toast.error('Mật khẩu mới phải từ 6 ký tự trở lên.');
      return;
    }
    setResetting(true);
    try {
      const res = await systemAdminApi.resetPassword(resetUser._id, { newPassword: newResetPw });
      toast.success(res.message);
      setResetUser(null);
      setNewResetPw('');
      queryClient.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    try {
      await systemAdminApi.deleteUser(deletingUser._id);
      toast.success('Đã xóa mềm tài khoản.');
      setDeletingUser(null);
      queryClient.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestoreUser = async (row) => {
    try {
      await systemAdminApi.restoreUser(row._id);
      toast.success('Đã khôi phục tài khoản.');
      queryClient.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const unitOptions = (unitsQuery.data?.data || []).map((u) => ({
    value: u._id,
    label: `${u.code} – ${u.name}`,
  }));

  const userColumns = [
    {
      key: 'username',
      header: 'Tài khoản / Email',
      render: (r) => (
        <div>
          <span className="font-mono font-semibold text-primary block">{r.username}</span>
          {(r.email || r.personId?.code) && (
            <span className="text-[11px] text-muted-foreground block">
              {[r.email, r.personId?.code].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'fullName',
      header: 'Họ và tên',
      render: (r) => <span className="font-semibold text-heading">{r.fullName}</span>,
    },
    {
      key: 'role',
      header: 'Vai trò phân quyền',
      render: (r) => (
        <Badge variant={r.role === 'admin' ? 'indigo' : 'neutral'}>
          {ROLE_LABELS[r.role] || r.role}
        </Badge>
      ),
    },
    {
      key: 'unit',
      header: 'Đơn vị',
      render: (r) => r.unitId?.name || '—',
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
          {r.deletedAt ? (
            <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestoreUser(r)}>
              Khôi phục
            </Button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => openEditUser(r)}
                title="Sửa tài khoản"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetUser(r);
                  setNewResetPw('');
                }}
                title="Đặt lại mật khẩu & mở khóa"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/15"
              >
                <KeyRound className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeletingUser(r)}
                title="Xóa mềm tài khoản"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/12"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const auditColumns = [
    {
      key: 'createdAt',
      header: 'Thời điểm',
      render: (r) => <span className="font-mono text-xs">{formatDateTimeVN(r.createdAt)}</span>,
    },
    {
      key: 'actor',
      header: 'Người thực hiện',
      render: (r) => (
        <div>
          <p className="font-semibold text-heading text-xs">{r.actorFullName}</p>
          <p className="font-mono text-[11px] text-muted-foreground">{r.actorUsername}</p>
        </div>
      ),
    },
    {
      key: 'module',
      header: 'Phân hệ',
      align: 'center',
      render: (r) => (
        <Badge variant="indigo">{formatModuleLabel(r.module)}</Badge>
      ),
    },
    {
      key: 'action',
      header: 'Hành động',
      render: (r) => (
        <Badge variant="neutral">{formatAuditActionLabel(r.action)}</Badge>
      ),
    },
    {
      key: 'summary',
      header: 'Nội dung ghi nhận',
      render: (r) => (
        <span className="block max-w-md truncate">
          {sanitizeUserFacingText(r.summary)}
        </span>
      ),
    },
  ];

  const storageData = storageQuery.data?.data;
  const allCollections = storageData?.collections || [];
  const filteredCollections = debouncedStorageKw.trim()
    ? allCollections.filter((c) => {
        const kw = normalizeVietnamese(debouncedStorageKw);
        const hay = normalizeVietnamese(`${c.key} ${c.module} ${c.label}`);
        return hay.includes(kw);
      })
    : allCollections;
  const pagedCollections = filteredCollections.slice(
    (storagePage - 1) * storageLimit,
    storagePage * storageLimit
  );

  const storageCollectionColumns = [
    {
      key: 'module',
      header: 'Phân hệ',
      align: 'center',
      className: 'w-32',
      render: (r) => (
        <Badge variant="indigo">
          {formatModuleLabel(r.module)}
        </Badge>
      ),
    },
    {
      key: 'key',
      header: 'Mã bảng dữ liệu',
      render: (r) => <span className="font-mono font-bold text-primary">{r.key}</span>,
    },
    {
      key: 'label',
      header: 'Nội dung dữ liệu lưu trữ',
      render: (r) => <span className="font-semibold text-heading">{r.label}</span>,
    },
    {
      key: 'activeCount',
      header: 'Bản ghi đang hoạt động',
      align: 'right',
      render: (r) => (
        <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">{r.activeCount}</span>
      ),
    },
    {
      key: 'deletedCount',
      header: 'Đã xóa mềm (Lưu trữ)',
      align: 'right',
      render: (r) =>
        r.deletedCount > 0 ? (
          <Badge variant="warning">{r.deletedCount} bản ghi</Badge>
        ) : (
          <span className="text-muted-foreground font-mono">0</span>
        ),
    },
    {
      key: 'totalCount',
      header: 'Tổng lưu trữ',
      align: 'right',
      render: (r) => (
        <span className="font-mono font-extrabold text-heading tabular-nums">{r.totalCount}</span>
      ),
    },
  ];

  return (
    <div className="space-y-2.5 2xl:space-y-3.5">
      <PageHeader
        title="Hệ thống: Cấu hình, Sức khỏe, Tài khoản & Sao lưu Dài hạn"
        description="Cấu hình vận hành trực tiếp trên giao diện, giám sát sức khỏe máy chủ & cơ sở dữ liệu, quản lý phân quyền 5 vai trò, nhật ký hoạt động và sao lưu khôi phục."
        actions={
          activeTab === 'users' ? (
            <>
              <Button
                variant="secondary"
                leftIcon={Users}
                onClick={() => {
                  setProvPreview(null);
                  setProvisionOpen(true);
                }}
              >
                Cấp tài khoản hàng loạt
              </Button>
              <Button leftIcon={Plus} onClick={openCreateUser}>
                Thêm tài khoản
              </Button>
            </>
          ) : activeTab === 'storage' ? (
            <>
              <input
                ref={backupUploadRef}
                type="file"
                accept=".json,.gz,application/json,application/gzip"
                className="hidden"
                onChange={handleUploadRestoreFile}
              />
              <Button
                variant="outline"
                leftIcon={RefreshCw}
                loading={storageQuery.isFetching}
                onClick={() => storageQuery.refetch()}
              >
                Làm mới dung lượng
              </Button>
              <Button
                variant="secondary"
                leftIcon={Upload}
                loading={restoringBackup}
                onClick={() => backupUploadRef.current?.click()}
              >
                Khôi phục từ tệp (.json / .gz)
              </Button>
              <Button
                leftIcon={Download}
                onClick={() => window.open(systemAdminApi.buildBackupDownloadUrl(), '_blank')}
              >
                Tải Bản Sao lưu Toàn bộ DB (.json)
              </Button>
            </>
          ) : null
        }
      />

      {/* Tabs M01 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-xl bg-muted gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'users' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Tài khoản &amp; Phân quyền</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audits')}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'audits' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Nhật ký hoạt động</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('storage')}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'storage' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <HardDrive className="w-4 h-4 shrink-0" />
            <span>Lưu trữ &amp; Sao lưu Dài hạn</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'settings' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Settings2 className="w-4 h-4 shrink-0" />
            <span>Cấu hình Hệ thống</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('health')}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'health' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Activity className="w-4 h-4 shrink-0" />
            <span>Sức khỏe Hệ thống</span>
          </button>
        </div>

        {activeTab === 'users' && (
          <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeDeleted}
              onChange={(e) => {
                setIncludeDeleted(e.target.checked);
                setUserPage(1);
              }}
              className="rounded border-border text-primary focus:ring-primary"
            />
            <span>Hiển thị cả tài khoản đã xóa mềm</span>
          </label>
        )}
      </div>

      {activeTab === 'users' ? (
        <>
          <SearchFilterBar
            keyword={userKw}
            onKeywordChange={(v) => {
              setUserKw(v);
              setUserPage(1);
            }}
            searchPlaceholder="Tìm theo tên đăng nhập hoặc họ tên (hỗ trợ gõ không dấu)..."
            hasActiveFilters={Boolean(roleFilter)}
            sortValue={userSortBy}
            onSortChange={(v) => {
              setUserSortBy(v);
              setUserPage(1);
            }}
            sortOptions={[
              { value: 'newest', label: 'Mới khởi tạo gần đây' },
              { value: 'updated_desc', label: 'Cập nhật gần nhất' },
              { value: 'title_asc', label: 'Họ tên (A → Z)' },
              { value: 'oldest', label: 'Cũ nhất trước' },
            ]}
            onReset={() => {
              setUserKw('');
              setRoleFilter('');
              setUserSortBy('newest');
              setUserPage(1);
            }}
            filters={[
              {
                key: 'role',
                placeholder: 'Tất cả vai trò',
                value: roleFilter,
                onChange: (v) => {
                  setRoleFilter(v);
                  setUserPage(1);
                },
                options: ROLE_OPTIONS,
              },
            ]}
          />

          <DataTable
            columns={userColumns}
            data={usersQuery.data?.data || []}
            loading={usersQuery.isLoading}
            onResetFilters={() => {
              setUserKw('');
              setRoleFilter('');
            }}
            pagination={{
              page: usersQuery.data?.meta?.page || userPage,
              limit: usersQuery.data?.meta?.limit || userLimit,
              total: usersQuery.data?.meta?.total || 0,
              onPageChange: setUserPage,
              onLimitChange: (l) => {
                setUserLimit(l);
                setUserPage(1);
              },
            }}
          />
        </>
      ) : activeTab === 'audits' ? (
        <>
          <SearchFilterBar
            keyword={auditKw}
            onKeywordChange={(v) => {
              setAuditKw(v);
              setAuditPage(1);
            }}
            searchPlaceholder="Tìm theo người thao tác, mã hồ sơ hoặc nội dung nhật ký..."
            hasActiveFilters={Boolean(auditModule || auditAction)}
            onReset={() => {
              setAuditKw('');
              setAuditModule('');
              setAuditAction('');
              setAuditPage(1);
            }}
            filters={[
              {
                key: 'module',
                placeholder: 'Tất cả phân hệ',
                value: auditModule,
                onChange: (v) => {
                  setAuditModule(v);
                  setAuditPage(1);
                },
                options: [
                  { value: 'M01', label: 'Quản trị Hệ thống' },
                  { value: 'M02', label: 'Danh mục & Đơn vị' },
                  { value: 'M03', label: 'Nhân sự & Chuyên gia' },
                  { value: 'M04', label: 'Đề tài NCKH Giảng viên' },
                  { value: 'M05', label: 'Đề tài NCKH Sinh viên' },
                  { value: 'M06', label: 'Công bố Khoa học' },
                  { value: 'M07', label: 'Tài liệu Giảng dạy & Sách' },
                  { value: 'M08', label: 'SHTT & Triển lãm' },
                  { value: 'M09', label: 'Nhóm Nghiên cứu' },
                  { value: 'M10', label: 'Quản lý Văn bản' },
                  { value: 'M11', label: 'Quy đổi Giờ & Báo cáo' },
                ],
              },
              {
                key: 'action',
                placeholder: 'Tất cả hành động',
                value: auditAction,
                onChange: (v) => {
                  setAuditAction(v);
                  setAuditPage(1);
                },
                options: [
                  { value: 'LOGIN', label: 'Đăng nhập' },
                  { value: 'CREATE', label: 'Thêm mới hồ sơ' },
                  { value: 'UPDATE', label: 'Cập nhật thông tin' },
                  { value: 'SOFT_DELETE', label: 'Xóa hồ sơ' },
                  { value: 'RESTORE', label: 'Khôi phục hồ sơ' },
                  { value: 'IMPORT_EXCEL', label: 'Nhập dữ liệu Excel' },
                  { value: 'UPLOAD_EVIDENCE', label: 'Tải tệp minh chứng' },
                  { value: 'ATTACH_CLOUD_LINK', label: 'Đính kèm liên kết đám mây' },
                  { value: 'FINALIZE_CONVERSION', label: 'Chốt sổ giờ NCKH' },
                  { value: 'SEND_REMINDER_EMAIL', label: 'Gửi thư nhắc việc' },
                  { value: 'UPDATE_SYSTEM_SETTINGS', label: 'Cập nhật cấu hình hệ thống' },
                  { value: 'AUTO_BACKUP', label: 'Sao lưu tự động' },
                  { value: 'EXPORT_BACKUP', label: 'Tải bản sao lưu' },
                  { value: 'RESTORE_BACKUP', label: 'Khôi phục dữ liệu' },
                  { value: 'BULK_PROVISION_USERS', label: 'Cấp tài khoản hàng loạt' },
                  { value: 'UNDO_ACTION', label: 'Hoàn tác thao tác' },
                  { value: 'STORAGE_MAINTENANCE', label: 'Bảo trì lưu trữ' },
                ],
              },
            ]}
          />

          <DataTable
            columns={auditColumns}
            data={auditsQuery.data?.data || []}
            loading={auditsQuery.isLoading}
            onRowClick={(row) => setSelectedLog(row)}
            pagination={{
              page: auditsQuery.data?.meta?.page || auditPage,
              limit: auditsQuery.data?.meta?.limit || auditLimit,
              total: auditsQuery.data?.meta?.total || 0,
              onPageChange: setAuditPage,
              onLimitChange: (l) => {
                setAuditLimit(l);
                setAuditPage(1);
              },
            }}
          />
        </>
      ) : activeTab === 'storage' ? (
        <>
          {/* Khung Cronjob Sao lưu Tự động đúng 00:00 (12h đêm hằng ngày) */}
          <Card className="p-4 sm:px-5 border-primary/25 bg-gradient-to-r from-[#F4F6FE] via-white to-emerald-50/50 dark:from-[#162045] dark:via-[#121A36] dark:to-[#13292D] space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-primary" />
                    <span>Cronjob Sao lưu Tự động 12h Tối (00:00 hằng đêm)</span>
                  </span>
                  <Badge variant={storageData?.backupCron?.enabled ? 'success' : 'neutral'}>
                    {storageData?.backupCron?.enabled
                      ? `Đang bật (${storageData.backupCron.schedule} · ${storageData.backupCron.timeZone})`
                      : 'Đang tắt'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Lần chạy tự động kế tiếp:{' '}
                  <strong className="text-heading">
                    {storageData?.backupCron?.nextRunAt
                      ? formatDateTimeVN(storageData.backupCron.nextRunAt)
                      : '00:00 đêm nay'}
                  </strong>{' '}
                  · Tự động xoay vòng chỉ lưu đúng{' '}
                  <strong>{storageData?.backupCron?.maxFiles ?? 5} bản sao lưu gần nhất</strong> (
                  <code>.json.gz</code>) tại thư mục <code>backups/</code> (tự xóa bản thứ 6 trở đi).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Play}
                  loading={runningBackup}
                  onClick={handleRunBackupNow}
                >
                  Chạy Sao lưu Gzip Ngay
                </Button>
              </div>
            </div>

            {(storageData?.backupFiles || []).length > 0 && (
              <div className="pt-2.5 border-t border-border/70 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-muted-foreground">
                  Các bản sao lưu đang giữ ({storageData.backupFiles.length}/
                  {storageData?.backupCron?.maxFiles ?? 5}):
                </span>
                {storageData.backupFiles.slice(0, 5).map((bf) => (
                  <div
                    key={bf.fileName}
                    className="inline-flex items-center rounded-lg bg-card border border-border overflow-hidden text-[11px]"
                  >
                    <a
                      href={systemAdminApi.buildSavedBackupFileUrl(bf.fileName)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 hover:bg-accent-soft text-heading hover:text-primary transition-colors font-mono"
                      title={`Tải về bản sao lưu lúc ${formatDateTimeVN(bf.createdAt)}`}
                    >
                      <Download className="w-3 h-3 text-primary" />
                      <span>{bf.fileName}</span>
                      <span className="text-muted-foreground">({formatFileSize(bf.sizeBytes)})</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setRestoreConfirmFile(bf.fileName)}
                      title="Khôi phục CSDL về bản sao lưu này"
                      className="px-2 py-1 border-l border-border bg-surface-subtle hover:bg-amber-50 dark:hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold transition-colors cursor-pointer"
                    >
                      Khôi phục
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* 3 Thẻ Giám sát Sức khỏe Lưu trữ Dài hạn + Công cụ Bảo trì an toàn */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-primary inline-flex items-center gap-1.5">
                  <Database className="w-4 h-4" />
                  <span>Cơ sở dữ liệu trung tâm ({storageData?.database?.name || 'nckh_vhb'})</span>
                </span>
                <Badge variant="indigo">Đã tối ưu chỉ mục</Badge>
              </div>
              <p className="text-xl font-extrabold text-heading tabular-nums">
                {formatFileSize(storageData?.database?.dataSizeBytes || 0)}{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  (Index: {formatFileSize(storageData?.database?.indexSizeBytes || 0)})
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                <strong>{storageData?.database?.totalActiveRecords ?? 0}</strong> bản ghi hoạt động ·{' '}
                <strong>{storageData?.database?.totalSoftDeletedRecords ?? 0}</strong> bản ghi xóa mềm lưu trữ
              </p>
            </Card>

            <Card className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 inline-flex items-center gap-1.5">
                  <Cloud className="w-4 h-4" />
                  <span>Lưu trữ Minh chứng Kép (File &amp; Cloud)</span>
                </span>
                <Badge variant="success">{storageData?.evidenceStorage?.uploadDirectory || 'uploads/YYYY/MM'}</Badge>
              </div>
              <p className="text-xl font-extrabold text-heading tabular-nums">
                {storageData?.evidenceStorage?.cloudLinksCount ?? 0} link Cloud{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  · {storageData?.evidenceStorage?.localActiveCount ?? 0} tệp vật lý (
                  {formatFileSize(storageData?.evidenceStorage?.diskTotalBytes || 0)})
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                Phân vùng tự động theo <code>Năm/Tháng</code> kết hợp dẫn link Drive/OneDrive tiết kiệm ổ cứng.
              </p>
            </Card>

            <Card className="p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-heading inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Bảo trì định kỳ an toàn</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Tệp rác: {storageData?.evidenceStorage?.orphanFilesCount ?? 0} (
                  {formatFileSize(storageData?.evidenceStorage?.orphanBytes || 0)})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={cleaningOrphans}
                  onClick={handleCleanupOrphans}
                >
                  Dọn tệp mồ côi
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  loading={trimmingLogs}
                  onClick={handleTrimRoutineLogs}
                >
                  Gọn log đăng nhập &gt; 1 năm
                </Button>
              </div>
            </Card>
          </div>

          <SearchFilterBar
            keyword={storageKw}
            onKeywordChange={(v) => {
              setStorageKw(v);
              setStoragePage(1);
            }}
            searchPlaceholder="Tìm nhanh theo tên bảng dữ liệu, phân hệ hoặc mô tả..."
            hasActiveFilters={false}
            onReset={() => {
              setStorageKw('');
              setStoragePage(1);
            }}
            filters={[]}
          />

          <DataTable
            columns={storageCollectionColumns}
            data={pagedCollections}
            loading={storageQuery.isLoading}
            onResetFilters={() => {
              setStorageKw('');
              setStoragePage(1);
            }}
            pagination={{
              page: storagePage,
              limit: storageLimit,
              total: filteredCollections.length,
              onPageChange: setStoragePage,
              onLimitChange: (l) => {
                setStorageLimit(l);
                setStoragePage(1);
              },
            }}
          />
        </>
      ) : null}

      {activeTab === 'settings' && <SystemSettingsPanel />}

      {activeTab === 'health' && <SystemHealthMonitorPanel />}

      {/* Modal Thêm / Sửa Tài khoản */}
      <Modal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Cập nhật tài khoản: ${editingUser.username}` : 'Tạo tài khoản người dùng mới'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setUserModalOpen(false)}>
              Hủy
            </Button>
            <Button size="sm" loading={isSubmitting} onClick={handleSubmit(onSaveUser)}>
              Lưu tài khoản
            </Button>
          </>
        }
      >
        <form onSubmit={handleSubmit(onSaveUser)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tên đăng nhập"
              required
              disabled={Boolean(editingUser)}
              placeholder="VD: chuyenvien02"
              error={errors.username?.message}
              {...register('username')}
            />
            {!editingUser ? (
              <PasswordInput
                label="Mật khẩu khởi tạo"
                required
                placeholder="Tối thiểu 6 ký tự"
                error={errors.password?.message}
                {...register('password')}
              />
            ) : (
              <Select
                label="Trạng thái hoạt động"
                options={[
                  { value: 'true', label: 'Đang hoạt động' },
                  { value: 'false', label: 'Khóa / Ngừng sử dụng' },
                ]}
                value={String(watch('isActive'))}
                onChange={(e) => {
                  setValue('isActive', e.target.value === 'true', { shouldDirty: true });
                }}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Họ và tên người dùng"
              required
              placeholder="Nhập họ tên đầy đủ"
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Input
              label="Email đăng nhập & khôi phục mật khẩu"
              type="email"
              placeholder="VD: ten@vhb.edu.vn hoặc Gmail"
              error={errors.email?.message}
              {...register('email')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Vai trò phân quyền"
              required
              options={ROLE_OPTIONS}
              error={errors.role?.message}
              {...register('role')}
            />
            <Select
              label="Đơn vị trực thuộc"
              placeholder="-- Chọn đơn vị --"
              options={unitOptions}
              {...register('unitId')}
            />
          </div>

          <Select
            label="Liên kết Hồ sơ Nhân sự cá nhân (Dành cho Giảng viên / Sinh viên)"
            placeholder="-- Không gắn hồ sơ cá nhân --"
            options={(peopleLookupQuery.data?.data || []).map((p) => ({
              value: p._id,
              label: `${p.code} – ${p.fullName}`,
            }))}
            {...register('personId')}
          />
        </form>
      </Modal>

      {/* Modal Đặt lại mật khẩu & mở khóa */}
      <Modal
        open={Boolean(resetUser)}
        onClose={() => setResetUser(null)}
        title={`Đặt lại mật khẩu: ${resetUser?.username}`}
        description="Thao tác này đồng thời xóa trạng thái tạm khóa 15 phút (nếu có)."
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setResetUser(null)}>
              Hủy
            </Button>
            <Button size="sm" loading={resetting} onClick={handleResetPassword}>
              Xác nhận đặt lại
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <PasswordInput
            label="Mật khẩu mới"
            required
            value={newResetPw}
            onChange={(e) => setNewResetPw(e.target.value)}
            placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">Điền nhanh:</span>
            {[
              { label: 'Mặc định 123456', val: '123456' },
              { label: 'Chuẩn Vhb@12345', val: 'Vhb@12345' },
              ...(resetUser?.username && resetUser.username.length >= 6
                ? [{ label: `Theo mã (${resetUser.username})`, val: resetUser.username }]
                : []),
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setNewResetPw(p.val)}
                className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  newResetPw === p.val
                    ? 'bg-primary text-white border-primary'
                    : 'bg-card text-heading border-border hover:border-primary/40'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      {/* Xác nhận xóa mềm tài khoản */}
      <ConfirmDialog
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleDeleteUser}
        title="Xóa mềm tài khoản người dùng"
        description={`Tài khoản "${deletingUser?.username}" (${deletingUser?.fullName}) sẽ bị thu hồi quyền đăng nhập tức thì trên mọi thiết bị. Bạn vẫn có thể khôi phục lại khi bật bộ lọc tài khoản đã xóa.`}
        confirmText="Đánh dấu xóa"
      />

      {/* Xác nhận Khôi phục CSDL từ bản sao lưu máy chủ */}
      <ConfirmDialog
        open={Boolean(restoreConfirmFile)}
        onClose={() => setRestoreConfirmFile('')}
        onConfirm={handleConfirmRestoreSaved}
        loading={restoringBackup}
        title="Khôi phục Cơ sở dữ liệu từ Bản sao lưu"
        description={`Hệ thống sẽ đồng bộ & khôi phục dữ liệu các phân hệ từ bản sao lưu "${restoreConfirmFile}" (vẫn bảo toàn mật khẩu hiện tại của các tài khoản và chuỗi nhật ký kiểm toán). Bạn có chắc chắn muốn thực hiện?`}
        confirmText="Xác nhận Khôi phục CSDL"
      />

      {/* Modal Cấp phát tài khoản hàng loạt tự động từ hồ sơ Nhân sự & Sinh viên M03 */}
      <Modal
        open={provisionOpen}
        onClose={() => setProvisionOpen(false)}
        title="Cấp phát tự động Tài khoản Đăng nhập từ Hồ sơ Nhân sự"
        description="Tự động tạo tài khoản theo Mã Giảng viên / Mã số Sinh viên (MSSV) và liên kết sẵn hồ sơ cá nhân + Khoa quản lý cho những nhân sự chưa có tài khoản."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setProvisionOpen(false)}>
              Đóng
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={provisioning}
              onClick={() => handleRunProvision(true)}
            >
              Xem trước số lượng
            </Button>
            <Button
              size="sm"
              loading={provisioning}
              onClick={() => handleRunProvision(false)}
            >
              Thực hiện Cấp phát ngay
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Select
              label="Nhóm đối tượng cần cấp tài khoản"
              value={provPersonType}
              onChange={(e) => {
                setProvPersonType(e.target.value);
                setProvPreview(null);
              }}
              options={[
                { value: 'lecturer', label: 'Giảng viên nội bộ (Vai trò: Giảng viên)' },
                { value: 'student', label: 'Sinh viên toàn trường (Vai trò: Sinh viên)' },
              ]}
            />
            <Select
              label="Phạm vi Khoa / Đơn vị"
              placeholder="Toàn bộ các Khoa / Viện"
              value={provUnitId}
              onChange={(e) => {
                setProvUnitId(e.target.value);
                setProvPreview(null);
              }}
              options={unitOptions}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {provPersonType === 'student' && (
              <Input
                label="Lọc riêng theo Khóa / Hệ (Tùy chọn)"
                placeholder="VD: K523, K524, K725... (Để trống = Tất cả)"
                value={provCohort}
                onChange={(e) => {
                  setProvCohort(e.target.value);
                  setProvPreview(null);
                }}
              />
            )}
            <PasswordInput
              label="Mật khẩu khởi tạo mặc định"
              required
              value={provDefaultPw}
              onChange={(e) => setProvDefaultPw(e.target.value)}
              placeholder="Tối thiểu 6 ký tự"
            />
          </div>

          {provPreview && (
            <div className="rounded-xl border border-primary/30 bg-accent-soft/60 p-3.5 space-y-2 text-xs">
              <p className="font-bold text-heading">
                Kết quả kiểm tra trước khi cấp phát:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-card p-2.5 border border-border">
                  <p className="text-muted-foreground text-[11px]">Tổng hồ sơ nhân sự khớp</p>
                  <p className="text-base font-extrabold text-heading tabular-nums">
                    {provPreview.totalMatchedPeople}
                  </p>
                </div>
                <div className="rounded-lg bg-card p-2.5 border border-border">
                  <p className="text-muted-foreground text-[11px]">Đã có tài khoản</p>
                  <p className="text-base font-extrabold text-muted-foreground tabular-nums">
                    {provPreview.alreadyHaveAccountCount}
                  </p>
                </div>
                <div className="rounded-lg bg-card p-2.5 border border-border">
                  <p className="text-muted-foreground text-[11px]">Sẽ tạo mới</p>
                  <p className="text-base font-extrabold text-primary tabular-nums">
                    {provPreview.toCreateCount}
                  </p>
                </div>
              </div>
              {provPreview.sampleUsernames?.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Ví dụ tài khoản sẽ tạo:{' '}
                  <span className="font-mono text-primary font-semibold">
                    {provPreview.sampleUsernames.map((s) => s.username).join(', ')}
                  </span>
                </p>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Drawer xem chi tiết Nhật ký */}
      <Drawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Chi tiết bản ghi Nhật ký hoạt động"
        subtitle={selectedLog ? formatDateTimeVN(selectedLog.createdAt) : ''}
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-muted/60">
              <div>
                <p className="text-muted-foreground">Người thực hiện</p>
                <p className="font-bold text-foreground mt-0.5">
                  {selectedLog.actorFullName} ({selectedLog.actorUsername})
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Phân hệ &amp; Hành động</p>
                <p className="font-bold text-primary mt-0.5">
                  {formatModuleLabel(selectedLog.module)} · {formatAuditActionLabel(selectedLog.action)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Đối tượng tác động</p>
                <p className="font-medium mt-0.5">
                  {formatAuditTargetCode(selectedLog.targetCode) || selectedLog.targetId || '—'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Địa chỉ IP</p>
                <p className="font-mono mt-0.5">{selectedLog.ipAddress || '—'}</p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-foreground mb-1">Mô tả thao tác</p>
              <p className="p-3 rounded-xl border border-border bg-card text-sm">
                {sanitizeUserFacingText(selectedLog.summary)}
              </p>
            </div>

            {selectedLog.changes && (
              <div>
                <p className="font-semibold text-foreground mb-1">Dữ liệu thay đổi (JSON)</p>
                <pre className="p-3.5 rounded-xl bg-[#141B45] text-slate-100 overflow-x-auto font-mono text-[11.5px] leading-relaxed">
                  {JSON.stringify(selectedLog.changes, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
