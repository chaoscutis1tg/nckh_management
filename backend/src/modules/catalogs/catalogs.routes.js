import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import { syncUnitDenormalizedFields } from '../../shared/services/relationalIntegrity.service.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { User } from '../system/user.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { Publication } from '../publications/publication.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Event } from '../ip-events/event.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { ConversionResult } from '../conversions/conversionResult.model.js';
import { Disbursement } from '../disbursements/disbursement.model.js';
import { Unit, UNIT_TYPES } from './unit.model.js';
import { Catalog, CATALOG_TYPES } from './catalog.model.js';

const router = Router();
const unitRepo = new BaseRepository(Unit, { defaultSearchFields: ['nameNormalized', 'code'] });
const catalogRepo = new BaseRepository(Catalog, { defaultSearchFields: ['nameNormalized', 'code'] });

// ================= ĐƠN VỊ (UNITS) =================

router.get(
  '/units',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_VIEW),
  asyncHandler(async (req, res) => {
    if (req.query.all === 'true') {
      const filter = { deletedAt: null };
      if (req.query.activeOnly === 'true') filter.isActive = true;
      const items = await Unit.find(filter).sort({ code: 1 }).lean();
      return sendSuccess(res, { data: items });
    }

    if (![ROLES.ADMIN, ROLES.STAFF].includes(req.user?.role)) {
      throw new ApiError(403, 'Chỉ Quản trị viên và Chuyên viên Phòng QLKH&XB mới có quyền quản lý bảng danh mục đơn vị.');
    }

    const { page, limit, keyword, unitType, isActive, includeDeleted } = req.query;
    const filters = {};
    if (unitType) filters.unitType = unitType;
    if (isActive === 'true') filters.isActive = true;
    if (isActive === 'false') filters.isActive = false;

    const result = await unitRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      includeDeleted: includeDeleted === 'true',
      sort: { code: 1 },
      sortBy: req.query.sortBy,
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

const unitBodySchema = z.object({
  code: z.string().trim().min(2, 'Mã đơn vị tối thiểu 2 ký tự').max(25),
  name: z.string().trim().min(2, 'Vui lòng nhập tên đơn vị'),
  unitType: z.enum(UNIT_TYPES).default('khoa'),
  description: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

router.post(
  '/units',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  validate({ body: unitBodySchema }),
  asyncHandler(async (req, res) => {
    const created = await unitRepo.create(
      { ...req.body, code: req.body.code.toUpperCase() },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M02',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm mới đơn vị "${created.name}" (${created.code})`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Thêm đơn vị thành công.', data: created });
  })
);

router.patch(
  '/units/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  validate({ body: unitBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const payload = { ...req.body };
    if (payload.code) payload.code = payload.code.toUpperCase();
    const updated = await unitRepo.updateById(req.params.id, payload, { actorId: req.user.sub });
    await syncUnitDenormalizedFields(updated);

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M02',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật đơn vị "${updated.name}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot, after: payload },
    });

    sendSuccess(res, { message: 'Cập nhật đơn vị thành công.', data: updated });
  })
);

router.delete(
  '/units/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const unit = await unitRepo.findByIdOrFail(req.params.id);

    // Quy tắc UC07: Không xóa đơn vị đang được bất kỳ hồ sơ nào tham chiếu -> chuyển sang ngừng sử dụng
    const refCounts = await Promise.all([
      User.countDocuments({ unitId: unit._id, deletedAt: null }),
      Person.countDocuments({ unitId: unit._id, deletedAt: null }),
      Project.countDocuments({ unitId: unit._id, deletedAt: null }),
      StudentProject.countDocuments({ unitId: unit._id, deletedAt: null }),
      Publication.countDocuments({ unitId: unit._id, deletedAt: null }),
      TeachingMaterial.countDocuments({ unitId: unit._id, deletedAt: null }),
      IpAsset.countDocuments({ unitId: unit._id, deletedAt: null }),
      Event.countDocuments({ unitId: unit._id, deletedAt: null }),
      ResearchGroup.countDocuments({ unitId: unit._id, deletedAt: null }),
      ConversionResult.countDocuments({ unitId: unit._id, deletedAt: null }),
      Disbursement.countDocuments({ unitId: unit._id, deletedAt: null }),
    ]);
    const totalRefs = refCounts.reduce((a, b) => a + b, 0);

    if (totalRefs > 0) {
      unit.isActive = false;
      unit.updatedBy = req.user.sub;
      await unit.save();

      await recordAudit(req, {
        action: 'DEACTIVATE_REFERENCED',
        module: 'M02',
        targetId: unit._id,
        targetCode: unit.code,
        summary: `Chuyển đơn vị "${unit.name}" sang Ngừng sử dụng do đang có ${totalRefs} hồ sơ tham chiếu`,
      });

      return sendSuccess(res, {
        message: `Đơn vị đang được ${totalRefs} hồ sơ tham chiếu nên hệ thống tự động chuyển sang trạng thái "Ngừng sử dụng" để bảo toàn lịch sử.`,
        data: { deactivatedInstead: true, item: unit },
      });
    }

    await unitRepo.softDelete(unit._id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M02',
      targetId: unit._id,
      targetCode: unit.code,
      summary: `Xóa mềm đơn vị "${unit.name}" (${unit.code})`,
    });

    return sendSuccess(res, { message: 'Đã xóa mềm đơn vị.', data: { deactivatedInstead: false } });
  })
);

router.post(
  '/units/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const restored = await unitRepo.restore(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M02',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục đơn vị "${restored.name}"`,
    });
    sendSuccess(res, { message: 'Đã khôi phục đơn vị.', data: restored });
  })
);

// ================= DANH MỤC DÙNG CHUNG (CATALOGS) =================

router.get(
  '/items',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_VIEW),
  asyncHandler(async (req, res) => {
    if (req.query.all === 'true') {
      const filter = { deletedAt: null };
      if (req.query.type) filter.type = req.query.type;
      if (req.query.activeOnly === 'true') filter.isActive = true;
      const items = await Catalog.find(filter).sort({ type: 1, sortOrder: 1, code: 1 }).lean();
      return sendSuccess(res, { data: items });
    }

    if (![ROLES.ADMIN, ROLES.STAFF].includes(req.user?.role)) {
      throw new ApiError(403, 'Chỉ Quản trị viên và Chuyên viên Phòng QLKH&XB mới có quyền quản lý bảng danh mục chuẩn.');
    }

    const { page, limit, keyword, type, isActive, includeDeleted } = req.query;
    const filters = {};
    if (type) filters.type = type;
    if (isActive === 'true') filters.isActive = true;
    if (isActive === 'false') filters.isActive = false;

    const result = await catalogRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      includeDeleted: includeDeleted === 'true',
      sort: { sortOrder: 1, code: 1 },
      sortBy: req.query.sortBy,
    });
    return sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

const catalogBodySchema = z.object({
  type: z.enum(CATALOG_TYPES),
  code: z.string().trim().min(1, 'Vui lòng nhập mã danh mục').max(40),
  name: z.string().trim().min(1, 'Vui lòng nhập tên danh mục'),
  sortOrder: z.coerce.number().int().optional().default(0),
  numericValue: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).nullable().optional().default(null)
  ),
  description: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

router.post(
  '/items',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  validate({ body: catalogBodySchema }),
  asyncHandler(async (req, res) => {
    const created = await catalogRepo.create(
      { ...req.body, code: req.body.code.toUpperCase() },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M02',
      targetId: created._id,
      targetCode: `${created.type}:${created.code}`,
      summary: `Thêm mục danh mục "${created.name}" (${created.type})`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Thêm danh mục thành công.', data: created });
  })
);

router.patch(
  '/items/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  validate({ body: catalogBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const payload = { ...req.body };
    if (payload.code) payload.code = payload.code.toUpperCase();
    const updated = await catalogRepo.updateById(req.params.id, payload, { actorId: req.user.sub });

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M02',
      targetId: updated._id,
      targetCode: `${updated.type}:${updated.code}`,
      summary: `Cập nhật danh mục "${updated.name}"`,
      changes: { before: updated.__beforeSnapshot, after: payload },
    });

    sendSuccess(res, { message: 'Cập nhật danh mục thành công.', data: updated });
  })
);

router.delete(
  '/items/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CATALOGS_MANAGE),
  asyncHandler(async (req, res) => {
    const item = await catalogRepo.findByIdOrFail(req.params.id);

    // Kiểm tra tham chiếu danh mục trên toàn bộ phân hệ nghiệp vụ (UC07)
    let refCount = 0;
    if (item.type === 'hoc_vi') {
      refCount = await Person.countDocuments({ academicDegree: item.name, deletedAt: null });
    } else if (item.type === 'linh_vuc') {
      const [c1, c2, c3] = await Promise.all([
        Project.countDocuments({ field: item.name, deletedAt: null }),
        StudentProject.countDocuments({ field: item.name, deletedAt: null }),
        TeachingMaterial.countDocuments({ field: item.name, deletedAt: null }),
      ]);
      refCount = c1 + c2 + c3;
    } else if (item.type === 'cap_quan_ly') {
      const [c1, c2] = await Promise.all([
        Project.countDocuments({ level: item.name, deletedAt: null }),
        Event.countDocuments({ level: item.name, deletedAt: null }),
      ]);
      refCount = c1 + c2;
    } else if (item.type === 'phan_loai_tap_chi') {
      refCount = await Publication.countDocuments({
        journalClassifications: item.code.toLowerCase(),
        deletedAt: null,
      });
    } else if (item.type === 'phan_loai_ky_yeu') {
      refCount = await Publication.countDocuments({
        proceedingLevel: item.code.toLowerCase(),
        deletedAt: null,
      });
    } else if (item.type === 'loai_shtt') {
      refCount = await IpAsset.countDocuments({
        ipType: item.code.toLowerCase(),
        deletedAt: null,
      });
    }

    if (refCount > 0) {
      item.isActive = false;
      item.updatedBy = req.user.sub;
      await item.save();

      await recordAudit(req, {
        action: 'DEACTIVATE_REFERENCED',
        module: 'M02',
        targetId: item._id,
        targetCode: item.code,
        summary: `Chuyển danh mục "${item.name}" sang Ngừng sử dụng do đang có ${refCount} hồ sơ tham chiếu`,
      });

      return sendSuccess(res, {
        message: `Danh mục đang được ${refCount} hồ sơ sử dụng nên được chuyển sang trạng thái "Ngừng sử dụng".`,
        data: { deactivatedInstead: true, item },
      });
    }

    await catalogRepo.softDelete(item._id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M02',
      targetId: item._id,
      targetCode: item.code,
      summary: `Xóa mềm danh mục "${item.name}"`,
    });

    return sendSuccess(res, { message: 'Đã xóa mềm mục danh mục.', data: { deactivatedInstead: false } });
  })
);

router.post(
  '/items/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const restored = await catalogRepo.restore(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M02',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục danh mục "${restored.name}"`,
    });
    sendSuccess(res, { message: 'Đã khôi phục mục danh mục.', data: restored });
  })
);

export default router;
