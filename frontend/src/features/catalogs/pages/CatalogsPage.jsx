import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Pencil, Trash2, RotateCcw, Building2, Tags } from 'lucide-react';
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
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
import { useAuthStore } from '../../../stores/auth.store.js';
import { toast } from '../../../stores/toast.store.js';
import { catalogsApi } from '../api/catalogs.api.js';

const UNIT_TYPE_OPTIONS = [
  { value: 'khoa', label: 'Khoa đào tạo' },
  { value: 'vien', label: 'Viện nghiên cứu' },
  { value: 'phong', label: 'Phòng chức năng' },
  { value: 'trung_tam', label: 'Trung tâm' },
  { value: 'khac', label: 'Đơn vị khác' },
];

const CATALOG_GROUPS = [
  { value: 'linh_vuc', label: 'Lĩnh vực nghiên cứu KHCN' },
  { value: 'cap_quan_ly', label: 'Cấp quản lý' },
  { value: 'trang_thai_de_tai', label: 'Trạng thái đề tài' },
  { value: 'hoc_vi', label: 'Học vị / Chức danh' },
  { value: 'dinh_muc_gio', label: 'Định mức giờ chuẩn NCKH' },
  { value: 'phan_loai_tap_chi', label: 'Phân loại tạp chí' },
  { value: 'phan_loai_ky_yeu', label: 'Phân loại kỷ yếu' },
  { value: 'loai_shtt', label: 'Loại sở hữu trí tuệ' },
];

const unitSchema = z.object({
  code: z.string().trim().min(2, 'Mã đơn vị tối thiểu 2 ký tự'),
  name: z.string().trim().min(2, 'Vui lòng nhập tên đơn vị'),
  unitType: z.enum(['khoa', 'vien', 'phong', 'trung_tam', 'khac']),
  description: z.string().optional().default(''),
  isActive: z.boolean().default(true),
});

const catalogItemSchema = z.object({
  type: z.string().min(1),
  code: z.string().trim().min(1, 'Vui lòng nhập mã danh mục'),
  name: z.string().trim().min(1, 'Vui lòng nhập tên hiển thị'),
  sortOrder: z.coerce.number().int().default(0),
  numericValue: z.string().optional().default(''),
  description: z.string().optional().default(''),
  isActive: z.boolean().default(true),
});

export default function CatalogsPage() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.isAdmin()); // Mục 2: Quản trị viên Toàn quyền, Chuyên viên Xem

  const [tab, setTab] = useUrlState('tab', 'units');
  const [keyword, setKeyword] = useUrlState('q', '');
  const debouncedKw = useDebounce(keyword);
  const [catalogType, setCatalogType] = useUrlState('type', 'linh_vuc');
  const [sortBy, setSortBy] = useUrlState('sort', 'code_asc');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useUrlState('page', 1);
  const [limit, setLimit] = useUrlState('limit', 20);

  // Modal & Confirm state
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [deletingTarget, setDeletingTarget] = useState(null);

  const unitsQuery = useQuery({
    queryKey: ['units', { page, limit, keyword: debouncedKw, sortBy, includeDeleted }],
    enabled: tab === 'units',
    queryFn: () =>
      catalogsApi.listUnits({
        page,
        limit,
        keyword: debouncedKw,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const itemsQuery = useQuery({
    queryKey: ['catalogs', { page, limit, keyword: debouncedKw, type: catalogType, sortBy, includeDeleted }],
    enabled: tab === 'items',
    queryFn: () =>
      catalogsApi.listItems({
        page,
        limit,
        keyword: debouncedKw,
        type: catalogType,
        sortBy: sortBy || undefined,
        includeDeleted: includeDeleted ? 'true' : undefined,
      }),
  });

  const unitForm = useForm({
    resolver: zodResolver(unitSchema),
    defaultValues: { code: '', name: '', unitType: 'khoa', description: '', isActive: true },
  });

  const itemForm = useForm({
    resolver: zodResolver(catalogItemSchema),
    defaultValues: { type: 'linh_vuc', code: '', name: '', sortOrder: 1, description: '', isActive: true },
  });

  const openCreateUnit = () => {
    setEditingUnit(null);
    unitForm.reset({ code: '', name: '', unitType: 'khoa', description: '', isActive: true });
    setUnitModalOpen(true);
  };

  const openEditUnit = (row) => {
    setEditingUnit(row);
    unitForm.reset({
      code: row.code,
      name: row.name,
      unitType: row.unitType,
      description: row.description || '',
      isActive: row.isActive,
    });
    setUnitModalOpen(true);
  };

  const saveUnit = async (values) => {
    try {
      if (editingUnit) {
        await catalogsApi.updateUnit(editingUnit._id, values);
        toast.success('Đã cập nhật đơn vị.');
      } else {
        await catalogsApi.createUnit(values);
        toast.success('Đã thêm đơn vị mới.');
      }
      setUnitModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['units'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const openCreateItem = () => {
    setEditingItem(null);
    itemForm.reset({
      type: catalogType,
      code: '',
      name: '',
      sortOrder: 1,
      numericValue: catalogType === 'dinh_muc_gio' ? '120' : '',
      description: '',
      isActive: true,
    });
    setItemModalOpen(true);
  };

  const openEditItem = (row) => {
    setEditingItem(row);
    itemForm.reset({
      type: row.type,
      code: row.code,
      name: row.name,
      sortOrder: row.sortOrder || 0,
      numericValue: row.numericValue !== null && row.numericValue !== undefined ? String(row.numericValue) : '',
      description: row.description || '',
      isActive: row.isActive,
    });
    setItemModalOpen(true);
  };

  const saveItem = async (values) => {
    try {
      if (editingItem) {
        await catalogsApi.updateItem(editingItem._id, values);
        toast.success('Đã cập nhật mục danh mục.');
      } else {
        await catalogsApi.createItem(values);
        toast.success('Đã thêm mục danh mục mới.');
      }
      setItemModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['catalogs'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    try {
      const res =
        deletingTarget.kind === 'unit'
          ? await catalogsApi.deleteUnit(deletingTarget.row._id)
          : await catalogsApi.deleteItem(deletingTarget.row._id);

      if (res.data?.deactivatedInstead) {
        toast.info(res.message);
      } else {
        toast.success(res.message);
      }
      setDeletingTarget(null);
      queryClient.invalidateQueries({ queryKey: ['units'] });
      queryClient.invalidateQueries({ queryKey: ['catalogs'] });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRestore = async (kind, row) => {
    try {
      if (kind === 'unit') {
        await catalogsApi.restoreUnit(row._id);
        queryClient.invalidateQueries({ queryKey: ['units'] });
      } else {
        await catalogsApi.restoreItem(row._id);
        queryClient.invalidateQueries({ queryKey: ['catalogs'] });
      }
      toast.success('Đã khôi phục thành công.');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const unitColumns = [
    {
      key: 'code',
      header: 'Mã đơn vị',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Tên Khoa / Viện / Phòng',
      render: (r) => <span className="font-semibold text-heading">{r.name}</span>,
    },
    {
      key: 'unitType',
      header: 'Loại hình',
      render: (r) => UNIT_TYPE_OPTIONS.find((o) => o.value === r.unitType)?.label || r.unitType,
    },
    {
      key: 'description',
      header: 'Ghi chú chức năng',
      cellClassName: 'text-muted-foreground max-w-xs truncate',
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
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-1">
                {r.deletedAt ? (
                  <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestore('unit', r)}>
                    Khôi phục
                  </Button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditUnit(r)}
                      title="Chỉnh sửa"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget({ kind: 'unit', row: r })}
                      title="Xóa / Ngừng sử dụng"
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

  const itemColumns = [
    {
      key: 'sortOrder',
      header: 'Thứ tự',
      align: 'center',
      render: (r) => <span className="font-mono text-xs text-muted-foreground">{r.sortOrder}</span>,
    },
    {
      key: 'code',
      header: 'Mã danh mục',
      render: (r) => <span className="font-mono font-bold text-primary">{r.code}</span>,
    },
    {
      key: 'name',
      header: 'Tên giá trị danh mục',
      render: (r) => <span className="font-semibold text-heading">{r.name}</span>,
    },
    ...(catalogType === 'dinh_muc_gio'
      ? [
          {
            key: 'numericValue',
            header: 'Định mức bắt buộc / năm',
            align: 'right',
            render: (r) => (
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-accent-soft text-primary font-mono font-bold text-xs">
                {r.numericValue ?? 120} giờ / năm
              </span>
            ),
          },
        ]
      : []),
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
    ...(canManage
      ? [
          {
            key: 'actions',
            header: 'Thao tác',
            align: 'right',
            render: (r) => (
              <div className="inline-flex items-center gap-1">
                {r.deletedAt ? (
                  <Button variant="secondary" size="sm" leftIcon={RotateCcw} onClick={() => handleRestore('item', r)}>
                    Khôi phục
                  </Button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditItem(r)}
                      title="Chỉnh sửa"
                      className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingTarget({ kind: 'item', row: r })}
                      title="Xóa / Ngừng sử dụng"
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

  const activeQuery = tab === 'units' ? unitsQuery : itemsQuery;

  return (
    <div className="space-y-2.5 2xl:space-y-3.5">
      <PageHeader
        code="M02"
        title="Danh mục & Đơn vị dùng chung"
        description={
          canManage
            ? 'Quản lý Khoa/Viện/Phòng và 7 nhóm danh mục chuẩn KHCN. Danh mục đang được tham chiếu sẽ tự chuyển sang Ngừng sử dụng khi xóa để bảo toàn dữ liệu lịch sử.'
            : 'Chế độ tra cứu danh mục & đơn vị dành cho Chuyên viên Phòng QLKH&XB.'
        }
        actions={
          canManage && (
            <Button
              leftIcon={Plus}
              onClick={tab === 'units' ? openCreateUnit : openCreateItem}
            >
              {tab === 'units' ? 'Thêm đơn vị' : 'Thêm giá trị danh mục'}
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border pb-2.5">
        <div className="inline-flex max-w-full overflow-x-auto p-1 rounded-xl bg-muted">
          <button
            type="button"
            onClick={() => {
              setTab('units');
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              tab === 'units' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0" />
            <span>Đơn vị trực thuộc (Khoa / Viện / Phòng)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('items');
              setPage(1);
            }}
            className={`inline-flex items-center gap-2 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              tab === 'items' ? 'bg-card text-heading shadow-xs' : 'text-muted-foreground hover:text-heading'
            }`}
          >
            <Tags className="w-4 h-4 shrink-0" />
            <span>Danh mục phân loại KHCN</span>
          </button>
        </div>

        {canManage && (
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
            <span>Hiển thị mục đã xóa mềm</span>
          </label>
        )}
      </div>

      {tab === 'items' && (
        <div className="vhb-chip-scroll">
          {CATALOG_GROUPS.map((g) => (
            <button
              key={g.value}
              type="button"
              onClick={() => {
                setCatalogType(g.value);
                setPage(1);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                catalogType === g.value
                  ? 'bg-primary text-white border-primary'
                  : 'bg-card text-muted-foreground border-border hover:bg-muted hover:text-heading'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}

      <SearchFilterBar
        keyword={keyword}
        onKeywordChange={(v) => {
          setKeyword(v);
          setPage(1);
        }}
        searchPlaceholder="Tìm theo mã hoặc tên (hỗ trợ gõ không dấu)..."
        sortValue={sortBy}
        onSortChange={(v) => {
          setSortBy(v);
          setPage(1);
        }}
        sortOptions={[
          { value: 'code_asc', label: 'Mã danh mục (A → Z)' },
          { value: 'title_asc', label: 'Tên hiển thị (A → Z)' },
          { value: 'updated_desc', label: 'Mới cập nhật gần đây' },
        ]}
        onReset={() => {
          setKeyword('');
          setSortBy('code_asc');
          setPage(1);
        }}
      />

      <DataTable
        columns={tab === 'units' ? unitColumns : itemColumns}
        data={activeQuery.data?.data || []}
        loading={activeQuery.isLoading}
        onResetFilters={() => setKeyword('')}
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

      {/* Modal Đơn vị */}
      <Modal
        open={unitModalOpen}
        onClose={() => setUnitModalOpen(false)}
        title={editingUnit ? `Sửa đơn vị: ${editingUnit.code}` : 'Thêm đơn vị mới'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setUnitModalOpen(false)}>
              Hủy
            </Button>
            <Button
              size="sm"
              loading={unitForm.formState.isSubmitting}
              onClick={unitForm.handleSubmit(saveUnit)}
            >
              Lưu đơn vị
            </Button>
          </>
        }
      >
        <form onSubmit={unitForm.handleSubmit(saveUnit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Mã đơn vị"
              required
              placeholder="VD: CNTT"
              error={unitForm.formState.errors.code?.message}
              {...unitForm.register('code')}
            />
            <Select
              label="Loại hình đơn vị"
              options={UNIT_TYPE_OPTIONS}
              {...unitForm.register('unitType')}
            />
          </div>
          <Input
            label="Tên đơn vị"
            required
            placeholder="VD: Khoa Công nghệ Thông tin"
            error={unitForm.formState.errors.name?.message}
            {...unitForm.register('name')}
          />
          <Textarea
            label="Mô tả / Ghi chú"
            rows={2}
            {...unitForm.register('description')}
          />
          {editingUnit && (
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input type="checkbox" {...unitForm.register('isActive')} />
              <span>Đang hoạt động</span>
            </label>
          )}
        </form>
      </Modal>

      {/* Modal Mục Danh mục */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Sửa danh mục: ${editingItem.code}` : 'Thêm giá trị danh mục'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setItemModalOpen(false)}>
              Hủy
            </Button>
            <Button
              size="sm"
              loading={itemForm.formState.isSubmitting}
              onClick={itemForm.handleSubmit(saveItem)}
            >
              Lưu danh mục
            </Button>
          </>
        }
      >
        <form onSubmit={itemForm.handleSubmit(saveItem)} className="space-y-4">
          <Select
            label="Nhóm danh mục"
            options={CATALOG_GROUPS}
            disabled={Boolean(editingItem)}
            {...itemForm.register('type')}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Mã giá trị"
              required
              placeholder="VD: LV_KT"
              error={itemForm.formState.errors.code?.message}
              {...itemForm.register('code')}
            />
            <Input
              label="Thứ tự hiển thị"
              type="number"
              {...itemForm.register('sortOrder')}
            />
          </div>
          <Input
            label={itemForm.watch('type') === 'dinh_muc_gio' ? 'Tên học vị / chức danh áp dụng (VD: Tiến sĩ)' : 'Tên hiển thị'}
            required
            placeholder="Nhập tên giá trị danh mục"
            error={itemForm.formState.errors.name?.message}
            {...itemForm.register('name')}
          />
          {itemForm.watch('type') === 'dinh_muc_gio' && (
            <Input
              label="Số giờ NCKH định mức bắt buộc / năm"
              type="number"
              min="0"
              required
              placeholder="VD: 180"
              {...itemForm.register('numericValue')}
            />
          )}
          {editingItem && (
            <label className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input type="checkbox" {...itemForm.register('isActive')} />
              <span>Đang hoạt động</span>
            </label>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa danh mục / đơn vị"
        description={`Xóa "${deletingTarget?.row?.name}"? Lưu ý: Nếu mục này đang được hồ sơ nhân sự hoặc đề tài tham chiếu, hệ thống sẽ tự động chuyển sang trạng thái "Ngừng sử dụng" để bảo toàn dữ liệu lịch sử.`}
        confirmText="Thực hiện"
      />
    </div>
  );
}
