import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { PAGINATION } from '../../config/constants.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { buildRoleScopeFilter, VHB_STUDENT_CODE_REGEX } from '../../shared/utils/scopeFilter.js';
import { renderOfficialReportWorksheet } from '../../shared/utils/excel.service.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { Unit } from '../catalogs/unit.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import {
  executeConversionCalculation,
  normalizeEligibleProducts,
  parseStartYearFromAcademicYear,
  PRODUCT_CATEGORY_LABELS,
} from './conversion.engine.js';
import { ConversionResult } from './conversionResult.model.js';
import {
  CONVERSION_PRODUCT_CATEGORIES,
  ConversionRule,
  DISTRIBUTION_MODES,
} from './conversionRule.model.js';

const router = Router();

const ruleRepo = new BaseRepository(ConversionRule, {
  defaultSearchFields: ['nameNormalized', 'ruleGroupCode', 'subTypeMatch'],
});

const resultRepo = new BaseRepository(ConversionResult, {
  defaultSearchFields: [
    'personNameNormalized',
    'personCode',
    'sourceTitleNormalized',
    'sourceCode',
    'ruleGroupCode',
  ],
  scopeConfig: {
    unitField: 'unitId',
    personIdFields: ['personId'],
    normalizedNameFields: ['personNameNormalized'],
  },
});

async function loadDegreeQuotaResolver() {
  const quotaItems = await Catalog.find({
    type: 'dinh_muc_gio',
    deletedAt: null,
    isActive: true,
  }).lean();

  const quotaMap = new Map();
  for (const item of quotaItems) {
    if (typeof item.numericValue === 'number' && item.numericValue >= 0) {
      quotaMap.set(item.nameNormalized || normalizeVietnamese(item.name), item.numericValue);
    }
  }

  return (degreeStr = '') => {
    const norm = normalizeVietnamese(degreeStr);
    if (norm && quotaMap.has(norm)) return quotaMap.get(norm);
    for (const [k, val] of quotaMap.entries()) {
      if (k && norm.includes(k)) return val;
    }
    if (norm.includes('giao su')) return 240;
    if (norm.includes('tien si')) return 180;
    if (norm.includes('thac si')) return 120;
    if (norm.includes('cu nhan') || norm.includes('ky su')) return 60;
    return 120;
  };
}

const ruleBodySchema = z.object({
  ruleGroupCode: z.string().trim().min(2, 'Mã quy tắc tối thiểu 2 ký tự').max(40),
  name: z.string().trim().min(3, 'Vui lòng nhập tên quy tắc quy đổi'),
  academicYear: z.string().trim().optional().default('ALL'),
  productCategory: z.enum(CONVERSION_PRODUCT_CATEGORIES),
  subTypeMatch: z.string().trim().optional().default('ALL'),
  standardPoints: z.coerce.number().min(0, 'Điểm chuẩn không được âm'),
  standardHours: z.coerce.number().min(0, 'Giờ chuẩn không được âm'),
  distributionMode: z.enum(DISTRIBUTION_MODES).optional().default('lead_bonus'),
  leadBonusPercent: z.coerce.number().min(0).max(100).optional().default(30),
  isActive: z.boolean().optional().default(true),
  notes: z.string().trim().optional().default(''),
  createNewVersion: z.boolean().optional().default(false),
  expectedUpdatedAt: z.string().optional(),
});

/**
 * Tải toàn bộ hồ sơ sản phẩm đủ điều kiện quy đổi của một năm học (dùng .lean() tối ưu RAM).
 */
async function loadEligibleProductsForYear(academicYear, unitId = '') {
  const startYear = parseStartYearFromAcademicYear(academicYear);
  const yearFilter = { $in: [startYear, startYear + 1] };
  const unitFilter =
    unitId && mongoose.Types.ObjectId.isValid(unitId)
      ? { unitId: new mongoose.Types.ObjectId(unitId) }
      : {};

  const [
    units,
    people,
    projects,
    studentProjects,
    publications,
    teachingMaterials,
    ipAssets,
    rules,
  ] = await Promise.all([
    Unit.find({ deletedAt: null }).select('_id code name').lean(),
    Person.find({ deletedAt: null })
      .select('_id code personType fullName fullNameNormalized academicDegree unitId isInternal')
      .lean(),
    Project.find({
      deletedAt: null,
      status: 'da_nghiem_thu',
      academicYear,
      ...unitFilter,
    }).lean(),
    StudentProject.find({
      deletedAt: null,
      status: 'da_nghiem_thu',
      academicYear,
      ...unitFilter,
    }).lean(),
    Publication.find({
      deletedAt: null,
      publishYear: yearFilter,
      ...unitFilter,
    }).lean(),
    TeachingMaterial.find({
      deletedAt: null,
      status: { $in: ['da_nghiem_thu', 'da_xuat_ban'] },
      publishYear: yearFilter,
      ...unitFilter,
    }).lean(),
    IpAsset.find({
      deletedAt: null,
      status: 'da_cap_bang',
      publishYear: yearFilter,
      ...unitFilter,
    }).lean(),
    ConversionRule.find({
      deletedAt: null,
      isLatest: true,
      isActive: true,
      academicYear: { $in: ['ALL', academicYear] },
    }).lean(),
  ]);

  const unitMap = new Map(units.map((u) => [String(u._id), u]));
  const personById = new Map(people.map((p) => [String(p._id), p]));
  const personByName = new Map(
    people.map((p) => [p.fullNameNormalized || normalizeVietnamese(p.fullName), p])
  );

  const products = normalizeEligibleProducts({
    projects,
    studentProjects,
    publications,
    teachingMaterials,
    ipAssets,
    unitMap,
    personById,
    personByName,
  });

  return { products, rules };
}

// ==================== 1. QUẢN LÝ QUY TẮC QUY ĐỔI (UC12) ====================

router.get(
  '/rules',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      productCategory,
      academicYear,
      allVersions,
      includeDeleted,
    } = req.query;

    const filters = {};
    if (allVersions !== 'true') filters.isLatest = true;
    if (productCategory) filters.productCategory = productCategory;
    if (academicYear) filters.academicYear = academicYear;

    const result = await ruleRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      includeDeleted: includeDeleted === 'true',
      sort: { productCategory: 1, standardHours: -1, version: -1 },
      sortBy: req.query.sortBy,
    });

    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/rules',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_MANAGE),
  validate({ body: ruleBodySchema }),
  asyncHandler(async (req, res) => {
    const groupCode = req.body.ruleGroupCode.toUpperCase();
    const latestExisting = await ConversionRule.findOne({ ruleGroupCode: groupCode })
      .sort({ version: -1 })
      .lean();

    if (latestExisting) {
      throw new ApiError(
        409,
        `Mã quy tắc "${groupCode}" đã tồn tại (v${latestExisting.version}). Vui lòng chọn mã khác hoặc chỉnh sửa quy tắc hiện có để nâng phiên bản.`
      );
    }

    const created = await ruleRepo.create(
      {
        ...req.body,
        ruleGroupCode: groupCode,
        version: 1,
        isLatest: true,
        isLockedBySnapshot: false,
      },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M11',
      targetId: created._id,
      targetCode: `${created.ruleGroupCode}@v1`,
      summary: `Thêm quy tắc quy đổi "${created.name}" (${created.ruleGroupCode} v1 – ${created.standardHours} giờ)`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: 'Thêm mới quy tắc quy đổi thành công.',
      data: created,
    });
  })
);

router.patch(
  '/rules/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_MANAGE),
  validate({ body: ruleBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const current = await ruleRepo.findByIdOrFail(req.params.id);
    const { createNewVersion, expectedUpdatedAt, ...patch } = req.body;

    // Quy tắc bất biến UC12: Quy tắc đã dùng để chốt bảng giờ thì KHÔNG sửa đè mà tự nhân bản thành phiên bản mới (v + 1)
    if (current.isLockedBySnapshot || createNewVersion) {
      current.isLatest = false;
      current.updatedBy = req.user.sub;
      await current.save();

      const latestInGroup = await ConversionRule.findOne({
        ruleGroupCode: current.ruleGroupCode,
      })
        .sort({ version: -1 })
        .lean();

      const nextVersion = (latestInGroup?.version || current.version) + 1;
      const newVersionDoc = await ConversionRule.create({
        ruleGroupCode: current.ruleGroupCode,
        version: nextVersion,
        previousVersionId: current._id,
        isLatest: true,
        isLockedBySnapshot: false,
        name: patch.name ?? current.name,
        academicYear: patch.academicYear ?? current.academicYear,
        productCategory: patch.productCategory ?? current.productCategory,
        subTypeMatch: patch.subTypeMatch ?? current.subTypeMatch,
        standardPoints: patch.standardPoints ?? current.standardPoints,
        standardHours: patch.standardHours ?? current.standardHours,
        distributionMode: patch.distributionMode ?? current.distributionMode,
        leadBonusPercent: patch.leadBonusPercent ?? current.leadBonusPercent,
        isActive: patch.isActive ?? current.isActive,
        notes: patch.notes ?? current.notes,
        createdBy: req.user.sub,
        updatedBy: req.user.sub,
      });

      await recordAudit(req, {
        action: 'VERSION_UPGRADE',
        module: 'M11',
        targetId: newVersionDoc._id,
        targetCode: `${newVersionDoc.ruleGroupCode}@v${nextVersion}`,
        summary: `Tạo phiên bản quy tắc mới ${newVersionDoc.ruleGroupCode} v${nextVersion} (bảo toàn lịch sử v${current.version} đã chốt)`,
        changes: patch,
      });

      return sendSuccess(res, {
        message: `Quy tắc cũ đã dùng chốt số liệu nên hệ thống tự động tạo phiên bản mới v${nextVersion} (bảo toàn dữ liệu lịch sử).`,
        data: newVersionDoc,
      });
    }

    if (patch.ruleGroupCode) patch.ruleGroupCode = patch.ruleGroupCode.toUpperCase();
    const updated = await ruleRepo.updateById(req.params.id, patch, {
      actorId: req.user.sub,
      expectedUpdatedAt,
    });

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M11',
      targetId: updated._id,
      targetCode: `${updated.ruleGroupCode}@v${updated.version}`,
      summary: `Cập nhật quy tắc quy đổi "${updated.name}" (${updated.ruleGroupCode} v${updated.version})`,
      changes: patch,
    });

    return sendSuccess(res, {
      message: 'Cập nhật quy tắc quy đổi thành công.',
      data: updated,
    });
  })
);

router.delete(
  '/rules/:id',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const rule = await ruleRepo.findByIdOrFail(req.params.id);
    if (rule.isLockedBySnapshot) {
      // Nếu đã tham chiếu trong bảng chốt lịch sử: chuyển sang ngừng áp dụng thay vì xóa
      rule.isActive = false;
      rule.updatedBy = req.user.sub;
      await rule.save();

      await recordAudit(req, {
        action: 'DEACTIVATE_RULE',
        module: 'M11',
        targetId: rule._id,
        targetCode: `${rule.ruleGroupCode}@v${rule.version}`,
        summary: `Ngừng áp dụng quy tắc đã chốt lịch sử "${rule.name}" (${rule.ruleGroupCode} v${rule.version})`,
      });

      return sendSuccess(res, {
        message: 'Quy tắc này đã gắn với bảng chốt lịch sử nên được chuyển sang trạng thái "Ngừng áp dụng".',
        data: rule,
      });
    }

    const deleted = await ruleRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M11',
      targetId: deleted._id,
      targetCode: `${deleted.ruleGroupCode}@v${deleted.version}`,
      summary: `Xóa mềm quy tắc quy đổi "${deleted.name}"`,
    });

    return sendSuccess(res, { message: 'Đã xóa mềm quy tắc quy đổi.', data: deleted });
  })
);

router.post(
  '/rules/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_MANAGE),
  asyncHandler(async (req, res) => {
    const restored = await ruleRepo.restore(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M11',
      targetId: restored._id,
      targetCode: `${restored.ruleGroupCode}@v${restored.version}`,
      summary: `Khôi phục quy tắc quy đổi "${restored.name}"`,
    });
    sendSuccess(res, { message: 'Đã khôi phục quy tắc quy đổi.', data: restored });
  })
);

// ==================== 2. TÍNH THỬ (DRY-RUN) & CHỐT GIỜ NĂM HỌC (UC13) ====================

const calcBodySchema = z.object({
  academicYear: z.string().trim().min(4, 'Vui lòng chọn năm học (VD: 2026-2027)'),
  unitId: z.string().trim().optional().default(''),
});

router.post(
  '/dry-run',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF),
  requirePermission(PERMISSIONS.CONVERSIONS_VIEW),
  validate({ body: calcBodySchema }),
  asyncHandler(async (req, res) => {
    const { academicYear, unitId } = req.body;
    const effectiveUnitId =
      req.user?.role === ROLES.FACULTY_LEADER
        ? String(req.user.unitId || '__NONE__')
        : unitId;

    const { products, rules } = await loadEligibleProductsForYear(academicYear, effectiveUnitId);
    let calculation = executeConversionCalculation({ products, rules, academicYear });

    if (req.user?.role === ROLES.LECTURER || req.user?.role === ROLES.STUDENT) {
      const selfNorm = normalizeVietnamese(req.user.fullName || '');
      const selfId = req.user.personId ? String(req.user.personId) : '';
      const filteredAllocations = calculation.allocations.filter(
        (a) =>
          (selfId && a.personId && String(a.personId) === selfId) ||
          (selfNorm && a.personNameNormalized === selfNorm)
      );
      const filteredLecturers = calculation.lecturerSummary.filter(
        (l) =>
          (selfId && l.personId && String(l.personId) === selfId) ||
          (selfNorm && normalizeVietnamese(l.personName) === selfNorm)
      );
      calculation = {
        ...calculation,
        allocations: filteredAllocations,
        lecturerSummary: filteredLecturers,
        unmatchedProducts: [],
        summary: {
          ...calculation.summary,
          totalLecturers: filteredLecturers.length,
          matchedProductCount: filteredAllocations.length,
          unmatchedProductCount: 0,
          totalPoints:
            Math.round(filteredAllocations.reduce((s, a) => s + a.convertedPoints, 0) * 100) / 100,
          totalHours:
            Math.round(filteredAllocations.reduce((s, a) => s + a.convertedHours, 0) * 100) / 100,
        },
      };
    }

    sendSuccess(res, {
      message: `Đã tính thử quy đổi năm học ${academicYear}: khớp ${calculation.summary.matchedProductCount} sản phẩm, ${calculation.summary.unmatchedProductCount} sản phẩm cần kiểm tra quy tắc.`,
      data: calculation,
    });
  })
);

router.post(
  '/finalize',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_MANAGE),
  validate({ body: calcBodySchema }),
  asyncHandler(async (req, res) => {
    const { academicYear } = req.body;
    const { products, rules } = await loadEligibleProductsForYear(academicYear);
    const calculation = executeConversionCalculation({ products, rules, academicYear });

    if (calculation.allocations.length === 0) {
      throw new ApiError(
        400,
        `Không có sản phẩm nào khớp quy tắc trong năm học ${academicYear} để chốt số liệu.`
      );
    }

    const prevCount = await ConversionResult.distinct('batchCode', { academicYear });
    const batchSeq = prevCount.length + 1;
    const batchCode = `CHOT-${academicYear.replace(/[^0-9-]/g, '')}-L${batchSeq}`;
    const finalizedAt = new Date();

    // Đánh dấu đợt chốt cũ của cùng năm học thành lịch sử (isLatestBatch: false) để giữ nguyên dấu vết
    await ConversionResult.updateMany(
      { academicYear, isLatestBatch: true },
      { $set: { isLatestBatch: false } }
    );

    const docsToInsert = calculation.allocations.map((item) => ({
      ...item,
      batchCode,
      isLatestBatch: true,
      finalizedAt,
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    }));

    await ConversionResult.insertMany(docsToInsert);

    // Khóa bất biến tất cả phiên bản quy tắc đã tham gia vào đợt chốt này (UC12)
    const usedRuleIds = Array.from(new Set(docsToInsert.map((d) => String(d.ruleId))));
    await ConversionRule.updateMany(
      { _id: { $in: usedRuleIds } },
      { $set: { isLockedBySnapshot: true } }
    );

    await recordAudit(req, {
      action: 'FINALIZE_CONVERSION',
      module: 'M11',
      targetCode: batchCode,
      summary: `Chốt bảng giờ NCKH năm học ${academicYear} (${batchCode}: ${calculation.summary.totalLecturers} nhân sự, ${calculation.summary.totalHours} giờ chuẩn)`,
      changes: calculation.summary,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã chốt thành công bảng quy đổi ${batchCode} (${calculation.summary.totalHours} giờ chuẩn cho ${calculation.summary.totalLecturers} nhân sự).`,
      data: {
        batchCode,
        ...calculation,
      },
    });
  })
);

// ==================== 3. TRA CỨU BẢNG TỔNG HỢP NHÂN SỰ & CHI TIẾT ĐÃ CHỐT ====================

router.get(
  '/lecturer-summary',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_VIEW),
  asyncHandler(async (req, res) => {
    const academicYear = String(req.query.academicYear || '2026-2027').trim();
    const unitId = String(req.query.unitId || '').trim();
    const personGroup = String(req.query.personGroup || '').trim();
    const keyword = String(req.query.keyword || '').trim().slice(0, 120);
    const safePage = Math.max(1, Number(req.query.page) || PAGINATION.DEFAULT_PAGE);
    const safeLimit = Math.min(
      PAGINATION.MAX_LIMIT,
      Math.max(PAGINATION.MIN_LIMIT, Number(req.query.limit) || PAGINATION.DEFAULT_LIMIT)
    );

    const matchStage = {
      deletedAt: null,
      isLatestBatch: true,
      academicYear,
    };

    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
      matchStage.unitId = new mongoose.Types.ObjectId(unitId);
    }

    // Phân quyền phạm vi cho Lãnh đạo Khoa (theo Khoa) và Giảng viên (cá nhân)
    if (req.user?.role === ROLES.FACULTY_LEADER) {
      if (req.user.unitId && mongoose.Types.ObjectId.isValid(req.user.unitId)) {
        matchStage.unitId = new mongoose.Types.ObjectId(req.user.unitId);
      } else {
        matchStage._id = null;
      }
    } else if (req.user?.role === ROLES.LECTURER || req.user?.role === ROLES.STUDENT) {
      const selfScope = buildRoleScopeFilter(req.user, {
        personIdFields: ['personId'],
        normalizedNameFields: ['personNameNormalized'],
      });
      if (selfScope.$or) {
        matchStage.$and = [...(matchStage.$and || []), { $or: selfScope.$or }];
      } else {
        Object.assign(matchStage, selfScope);
      }
    }

    const studentDocs = await Person.find({ deletedAt: null, personType: 'student' })
      .select('_id fullNameNormalized')
      .lean();
    const studentIdSet = new Set(studentDocs.map((s) => String(s._id)));
    const studentObjIds = studentDocs.map((s) => s._id);

    if (personGroup === 'student') {
      const stuClause = {
        $or: [
          { personCode: /^SV-/i },
          ...(studentObjIds.length > 0 ? [{ personId: { $in: studentObjIds } }] : []),
        ],
      };
      matchStage.$and = [...(matchStage.$and || []), stuClause];
    } else if (personGroup === 'lecturer') {
      const lecClause = {
        personCode: { $not: /^SV-/i },
        ...(studentObjIds.length > 0 ? { personId: { $nin: studentObjIds } } : {}),
      };
      matchStage.$and = [...(matchStage.$and || []), lecClause];
    }

    if (keyword) {
      const norm = normalizeVietnamese(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const raw = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const kwOr = [
        { personNameNormalized: { $regex: norm, $options: 'i' } },
        { personCode: { $regex: raw, $options: 'i' } },
      ];
      if (matchStage.$and) {
        matchStage.$and.push({ $or: kwOr });
      } else {
        matchStage.$or = kwOr;
      }
    }

    const [resolveQuota, [aggResult]] = await Promise.all([
      loadDegreeQuotaResolver(),
      ConversionResult.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            personKey: { $ifNull: ['$personId', '$personNameNormalized'] },
          },
          personId: { $first: '$personId' },
          personCode: { $first: '$personCode' },
          personName: { $first: '$personName' },
          academicDegree: { $first: '$academicDegree' },
          unitCode: { $first: '$unitCode' },
          unitName: { $first: '$unitName' },
          batchCode: { $first: '$batchCode' },
          finalizedAt: { $max: '$finalizedAt' },
          productCount: { $sum: 1 },
          leadCount: { $sum: { $cond: ['$isLeadContributor', 1, 0] } },
          totalPoints: { $sum: '$convertedPoints' },
          totalHours: { $sum: '$convertedHours' },
        },
      },
      { $sort: { totalHours: -1, personName: 1 } },
      {
        $facet: {
          items: [{ $skip: (safePage - 1) * safeLimit }, { $limit: safeLimit }],
          totals: [
            {
              $group: {
                _id: null,
                totalLecturers: { $sum: 1 },
                grandHours: { $sum: '$totalHours' },
                grandPoints: { $sum: '$totalPoints' },
                grandAllocations: { $sum: '$productCount' },
              },
            },
          ],
        },
      },
    ]),
    ]);

    const items = (aggResult?.items || []).map((r, i) => {
      const totalHours = Math.round(r.totalHours * 100) / 100;
      const isStudentPerson =
        VHB_STUDENT_CODE_REGEX.test(String(r.personCode || '')) ||
        (r.personId && studentIdSet.has(String(r.personId)));
      const quotaHours = isStudentPerson ? 0 : resolveQuota(r.academicDegree);
      const diffHours = isStudentPerson ? 0 : Math.round((totalHours - quotaHours) * 100) / 100;
      const completionPct = isStudentPerson
        ? 100
        : quotaHours > 0
          ? Math.round((totalHours / quotaHours) * 100)
          : 100;
      const quotaStatus = isStudentPerson
        ? 'student_exempt'
        : diffHours > 0
          ? 'exceeded'
          : diffHours === 0
            ? 'met'
            : 'short';

      return {
        _id: String(r.personId || r._id?.personKey || i),
        rank: (safePage - 1) * safeLimit + i + 1,
        personId: r.personId,
        personType: isStudentPerson ? 'student' : 'lecturer',
        personGroup: isStudentPerson ? 'student' : 'lecturer',
        personCode: r.personCode || '—',
        personName: r.personName,
        academicDegree: r.academicDegree,
        unitCode: r.unitCode,
        unitName: r.unitName || 'Chưa gắn đơn vị',
        batchCode: r.batchCode,
        finalizedAt: r.finalizedAt,
        productCount: r.productCount,
        leadCount: r.leadCount,
        totalPoints: Math.round(r.totalPoints * 100) / 100,
        totalHours,
        quotaHours,
        diffHours,
        completionPct,
        quotaStatus,
      };
    });

    const overview = aggResult?.totals?.[0] || {
      totalLecturers: 0,
      grandHours: 0,
      grandPoints: 0,
      grandAllocations: 0,
    };

    sendSuccess(res, {
      data: items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total: overview.totalLecturers,
        totalPages: Math.max(1, Math.ceil(overview.totalLecturers / safeLimit)),
        overview: {
          academicYear,
          totalLecturers: overview.totalLecturers,
          grandHours: Math.round(overview.grandHours * 100) / 100,
          grandPoints: Math.round(overview.grandPoints * 100) / 100,
          grandAllocations: overview.grandAllocations,
        },
      },
    });
  })
);

router.get(
  '/results',
  requireAuth,
  requirePermission(PERMISSIONS.CONVERSIONS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      academicYear = '2026-2027',
      unitId,
      productCategory,
      personGroup,
    } = req.query;
    const filters = { isLatestBatch: true };
    if (academicYear) filters.academicYear = academicYear;
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) filters.unitId = unitId;
    if (productCategory) filters.productCategory = productCategory;

    const extraClauses = [];
    if (personGroup === 'student' || personGroup === 'lecturer') {
      const studentObjIds = await Person.find({ deletedAt: null, personType: 'student' }).distinct('_id');
      if (personGroup === 'student') {
        extraClauses.push({
          $or: [
            { personCode: VHB_STUDENT_CODE_REGEX },
            ...(studentObjIds.length > 0 ? [{ personId: { $in: studentObjIds } }] : []),
          ],
        });
      } else {
        extraClauses.push({
          personCode: { $not: VHB_STUDENT_CODE_REGEX },
          ...(studentObjIds.length > 0 ? { personId: { $nin: studentObjIds } } : {}),
        });
      }
    }

    const result = await resultRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      extraClauses,
      sort: { convertedHours: -1, createdAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
    });

    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

// ==================== 4. XUẤT BÁO CÁO TỔNG HỢP EXCEL 3 SHEET (UC10 & UC14) ====================

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const academicYear = String(req.query.academicYear || '2026-2027').trim();
    const unitId = String(req.query.unitId || '').trim();

    let scopedUnitId = '';
    const filter = { deletedAt: null, isLatestBatch: true, academicYear };
    if (req.user?.role === ROLES.FACULTY_LEADER && req.user.unitId) {
      scopedUnitId = String(req.user.unitId);
      filter.unitId = new mongoose.Types.ObjectId(req.user.unitId);
    } else if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
      scopedUnitId = unitId;
      filter.unitId = new mongoose.Types.ObjectId(unitId);
    }

    const [resolveQuota, rows, unitDoc] = await Promise.all([
      loadDegreeQuotaResolver(),
      ConversionResult.find(filter)
        .sort({ unitCode: 1, personName: 1, convertedHours: -1 })
        .lean(),
      scopedUnitId ? Unit.findById(scopedUnitId).select('code name').lean() : Promise.resolve(null),
    ]);

    const issuingDept = unitDoc
      ? unitDoc.name.toUpperCase()
      : 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN';
    const documentNo = unitDoc
      ? `Số: ....../BC-VHB-${unitDoc.code}`
      : 'Số: ....../BC-VHB-QLKH';
    const reporterName = req.user?.fullName || '';

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Phòng QLKH&XB – Trường Đại học Victoria Hòa Bình';
    workbook.created = new Date();

    const byPerson = new Map();
    const byUnit = new Map();

    for (const r of rows) {
      const pKey = r.personId ? String(r.personId) : r.personNameNormalized;
      const pAgg = byPerson.get(pKey) || {
        personCode: r.personCode || '—',
        personName: r.personName,
        degree: r.academicDegree || '—',
        unitName: r.unitName || 'Chưa gắn đơn vị',
        productCount: 0,
        totalPoints: 0,
        totalHours: 0,
        batchCode: r.batchCode,
      };
      pAgg.productCount += 1;
      pAgg.totalPoints = Math.round((pAgg.totalPoints + r.convertedPoints) * 100) / 100;
      pAgg.totalHours = Math.round((pAgg.totalHours + r.convertedHours) * 100) / 100;
      byPerson.set(pKey, pAgg);

      const uKey = r.unitCode || 'CHUNG';
      const uAgg = byUnit.get(uKey) || {
        unitCode: uKey,
        unitName: r.unitName || 'Cấp Trường / Liên đơn vị',
        lecturerSet: new Set(),
        allocationCount: 0,
        totalPoints: 0,
        totalHours: 0,
      };
      uAgg.lecturerSet.add(pKey);
      uAgg.allocationCount += 1;
      uAgg.totalPoints = Math.round((uAgg.totalPoints + r.convertedPoints) * 100) / 100;
      uAgg.totalHours = Math.round((uAgg.totalHours + r.convertedHours) * 100) / 100;
      byUnit.set(uKey, uAgg);
    }

    // Sheet 1: Tổng hợp Giờ NCKH & Định mức theo Nhân sự (Chuẩn hành chính NĐ 30/2020)
    const s1 = workbook.addWorksheet('TongHop_GiangVien');
    const sheet1Rows = Array.from(byPerson.values())
      .sort((a, b) => b.totalHours - a.totalHours)
      .map((item, idx) => {
        const isStudentPerson = /^SV-/i.test(String(item.personCode || ''));
        const quotaHours = isStudentPerson ? 0 : resolveQuota(item.degree === '—' ? '' : item.degree);
        const diffHours = isStudentPerson ? 0 : Math.round((item.totalHours - quotaHours) * 100) / 100;
        const quotaLabel = isStudentPerson
          ? 'Sinh viên NCKH (Không áp định mức GV)'
          : diffHours > 0
            ? `Vượt định mức (+${diffHours}h)`
            : diffHours === 0
              ? 'Đạt định mức (100%)'
              : `Thiếu định mức (${diffHours}h)`;
        return {
          stt: idx + 1,
          ...item,
          quotaHours,
          diffHours,
          quotaLabel,
        };
      });

    renderOfficialReportWorksheet(s1, {
      reportTitle: `BÁO CÁO TỔNG HỢP KHỐI LƯỢNG VÀ GIỜ CHUẨN NCKH NĂM HỌC ${academicYear}`,
      subtitle: unitDoc
        ? `Đơn vị: ${unitDoc.name} · Tổng số: ${sheet1Rows.length} nhân sự tham gia NCKH`
        : `Phạm vi: Toàn Trường Đại học Victoria Hòa Bình · Tổng số: ${sheet1Rows.length} nhân sự`,
      issuingDept,
      documentNo,
      reporterName,
      columns: [
        { header: 'STT', key: 'stt', width: 8 },
        { header: 'Mã nhân sự', key: 'personCode', width: 18 },
        { header: 'Họ và tên', key: 'personName', width: 28 },
        { header: 'Học vị / Chức danh', key: 'degree', width: 20 },
        { header: 'Đơn vị (Khoa / Viện)', key: 'unitName', width: 30 },
        { header: 'Số sản phẩm KHCN', key: 'productCount', width: 18 },
        { header: 'Tổng điểm quy đổi', key: 'totalPoints', width: 18 },
        { header: 'Tổng giờ đạt được', key: 'totalHours', width: 20 },
        { header: 'Định mức giờ chuẩn', key: 'quotaHours', width: 20 },
        { header: 'Chênh lệch (+/-)', key: 'diffHours', width: 18 },
        { header: 'Kết luận định mức', key: 'quotaLabel', width: 22 },
        { header: 'Mã đợt chốt', key: 'batchCode', width: 22 },
      ],
      rows: sheet1Rows,
      sumKeys: ['productCount', 'totalPoints', 'totalHours', 'quotaHours', 'diffHours'],
    });

    // Sheet 2: Chi tiết Từng Sản phẩm & Phiên bản Quy tắc
    const s2 = workbook.addWorksheet('ChiTiet_QuyDoi');
    const sheet2Rows = rows.map((r, idx) => ({
      stt: idx + 1,
      academicYear: r.academicYear,
      personName: r.personName,
      unitName: r.unitName || '—',
      contributorRole: r.contributorRole,
      categoryLabel: PRODUCT_CATEGORY_LABELS[r.productCategory] || r.productCategory,
      sourceCode: r.sourceCode,
      sourceTitle: r.sourceTitle,
      ruleVersionTag: `${r.ruleGroupCode} (v${r.ruleVersion})`,
      productStandardHours: r.productStandardHours,
      sharePct: `${Math.round(r.shareRatio * 10000) / 100}%`,
      convertedPoints: r.convertedPoints,
      convertedHours: r.convertedHours,
    }));

    renderOfficialReportWorksheet(s2, {
      reportTitle: `BẢNG KÊ CHI TIẾT QUY ĐỔI SẢN PHẨM KHCN NĂM HỌC ${academicYear}`,
      subtitle: `Gồm ${sheet2Rows.length} lượt ghi nhận giờ chuẩn từ đề tài, bài báo, học liệu và SHTT`,
      issuingDept,
      documentNo,
      reporterName,
      columns: [
        { header: 'STT', key: 'stt', width: 8 },
        { header: 'Năm học', key: 'academicYear', width: 14 },
        { header: 'Họ tên nhân sự', key: 'personName', width: 26 },
        { header: 'Đơn vị', key: 'unitName', width: 26 },
        { header: 'Vai trò', key: 'contributorRole', width: 18 },
        { header: 'Nhóm sản phẩm', key: 'categoryLabel', width: 28 },
        { header: 'Mã hồ sơ', key: 'sourceCode', width: 20 },
        { header: 'Tên sản phẩm KHCN', key: 'sourceTitle', width: 44 },
        { header: 'Mã quy tắc & Phiên bản', key: 'ruleVersionTag', width: 24 },
        { header: 'Giờ trần SP', key: 'productStandardHours', width: 14 },
        { header: 'Tỷ lệ hưởng (%)', key: 'sharePct', width: 16 },
        { header: 'Điểm quy đổi', key: 'convertedPoints', width: 15 },
        { header: 'Giờ quy đổi', key: 'convertedHours', width: 15 },
      ],
      rows: sheet2Rows,
      sumKeys: ['convertedPoints', 'convertedHours'],
    });

    // Sheet 3: Thống kê theo Đơn vị (Khoa / Viện)
    const s3 = workbook.addWorksheet('ThongKe_DonVi');
    const sheet3Rows = Array.from(byUnit.values())
      .sort((a, b) => b.totalHours - a.totalHours)
      .map((u, idx) => ({
        stt: idx + 1,
        unitCode: u.unitCode,
        unitName: u.unitName,
        lecturerCount: u.lecturerSet.size,
        allocationCount: u.allocationCount,
        totalPoints: u.totalPoints,
        totalHours: u.totalHours,
      }));

    renderOfficialReportWorksheet(s3, {
      reportTitle: `BÁO CÁO THỐNG KÊ KHỐI LƯỢNG NCKH THEO ĐƠN VỊ NĂM HỌC ${academicYear}`,
      subtitle: `Tổng hợp ${sheet3Rows.length} Khoa / Viện / Đơn vị trực thuộc Trường Đại học Victoria Hòa Bình`,
      issuingDept,
      documentNo,
      reporterName,
      columns: [
        { header: 'STT', key: 'stt', width: 8 },
        { header: 'Mã đơn vị', key: 'unitCode', width: 16 },
        { header: 'Tên Khoa / Viện / Đơn vị', key: 'unitName', width: 34 },
        { header: 'Số nhân sự có giờ NCKH', key: 'lecturerCount', width: 22 },
        { header: 'Số lượt đóng góp SP', key: 'allocationCount', width: 20 },
        { header: 'Tổng điểm quy đổi', key: 'totalPoints', width: 20 },
        { header: 'Tổng giờ chuẩn NCKH', key: 'totalHours', width: 22 },
      ],
      rows: sheet3Rows,
      sumKeys: ['lecturerCount', 'allocationCount', 'totalPoints', 'totalHours'],
    });

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Bao_Cao_Quy_Doi_Gio_NCKH_VHB_${academicYear}.xlsx"`
    );
    return res.send(buffer);
  })
);

export default router;
