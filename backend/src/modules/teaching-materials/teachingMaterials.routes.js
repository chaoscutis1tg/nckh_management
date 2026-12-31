import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import {
  computeCouncilAverageFromMembers,
  detectCouncilMemberConflicts,
} from '../../shared/base/subSchemas.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { assertValidTeachingMaterialLifecycle } from '../../shared/services/lifecycle.service.js';
import {
  assertConversionLockedStatusNotRegressed,
  cascadeAfterRecordRestore,
  cascadeBeforeGenericRecordSoftDelete,
} from '../../shared/services/relationalIntegrity.service.js';
import { uploadExcelMemory } from '../../shared/middlewares/excelUpload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { suggestNextCodeForModel } from '../../shared/utils/codeGenerator.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { suggestEvaluationGrade } from '../../shared/utils/grading.js';
import { maskListForUser } from '../../shared/utils/scopeFilter.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  EDITION_TYPES,
  FORMAT_TYPES,
  MATERIAL_LANGUAGES,
  MATERIAL_STATUSES,
  MATERIAL_TYPES,
  TeachingMaterial,
} from './teachingMaterial.model.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER));
const materialRepo = new BaseRepository(TeachingMaterial, {
  defaultSearchFields: ['titleNormalized', 'editorNameNormalized', 'code', 'courseCode', 'isbn'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
    normalizedNameFields: ['editorNameNormalized'],
    rawNameFields: ['members.fullName'],
  },
});

const TYPE_PREFIX = {
  giao_trinh: 'GT',
  bai_giang: 'BG',
  chuyen_khao: 'CK',
  tham_khao: 'TK',
  hoc_lieu_so: 'HL',
  de_cuong_hoc_phan: 'DC',
};

const TYPE_LABELS = {
  giao_trinh: 'Giáo trình',
  bai_giang: 'Bài giảng',
  chuyen_khao: 'Sách chuyên khảo',
  tham_khao: 'Sách tham khảo',
  hoc_lieu_so: 'Học liệu số / E-Learning',
  de_cuong_hoc_phan: 'Tài liệu đào tạo / Đề cương HP',
};

const EXCEL_COLUMNS = [
  { key: 'materialType', header: 'Loại tài liệu* (giao_trinh/bai_giang/chuyen_khao/tham_khao/hoc_lieu_so/de_cuong_hoc_phan)', width: 44 },
  { key: 'code', header: 'Mã tài liệu* (VD: GT-CNTT-2026-001)', width: 26 },
  { key: 'title', header: 'Tên giáo trình / bài giảng / sách*', width: 44 },
  { key: 'editorName', header: 'Họ tên Chủ biên*', width: 26 },
  { key: 'unitCode', header: 'Mã đơn vị biên soạn (VD: CNTT)', width: 22 },
  { key: 'publishYear', header: 'Năm biên soạn / xuất bản*', width: 20 },
  { key: 'courseCode', header: 'Mã học phần (Giáo trình/Bài giảng)', width: 24 },
  { key: 'courseName', header: 'Tên học phần', width: 30 },
  { key: 'credits', header: 'Số tín chỉ', width: 14 },
  { key: 'isbn', header: 'ISBN (Sách CK/TK)', width: 22 },
  { key: 'pageCount', header: 'Số trang', width: 14 },
  { key: 'budget', header: 'Kinh phí (VNĐ)', width: 18 },
];

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const mType = MATERIAL_TYPES.includes(req.query.materialType) ? req.query.materialType : 'giao_trinh';
    const code = await suggestNextCodeForModel(TeachingMaterial, {
      prefix: TYPE_PREFIX[mType],
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

// ================= UC09 & UC10: EXCEL TÀI LIỆU GIẢNG DẠY =================

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'TaiLieuGiangDay_M07',
      columns: EXCEL_COLUMNS,
      rows: [
        {
          materialType: 'giao_trinh',
          code: 'GT-CNTT-2026-010',
          title: 'Giáo trình Nhập môn Trí tuệ Nhân tạo và Học máy',
          editorName: 'TS. Nguyễn Văn An',
          unitCode: 'CNTT',
          publishYear: '2026',
          courseCode: 'IT3012',
          courseName: 'Trí tuệ nhân tạo',
          credits: '3',
          isbn: '',
          pageCount: '240',
          budget: '25000000',
        },
      ],
      instruction:
        '1. Loại tài liệu nhận một trong 6 giá trị: giao_trinh, bai_giang, chuyen_khao, tham_khao, hoc_lieu_so, de_cuong_hoc_phan.\n2. Mã tài liệu không trùng với dữ liệu đã có.',
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Tai_Lieu_Giang_Day_VHB.xlsx"');
    return res.send(buffer);
  })
);

router.post(
  '/excel/preview',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  uploadExcelMemory.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'Vui lòng chọn tệp Excel (.xlsx).');

    const [units, existingDocs] = await Promise.all([
      Unit.find({ deletedAt: null }).select('_id code name').lean(),
      TeachingMaterial.find({}).select('code').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seenCodes = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const materialType = raw.materialType?.toLowerCase();
        const code = raw.code?.toUpperCase();
        const title = raw.title?.trim();
        const editorName = raw.editorName?.trim();
        const publishYear = Number(raw.publishYear || new Date().getFullYear());

        if (!MATERIAL_TYPES.includes(materialType)) {
          reasons.push(
            'Loại tài liệu phải là giao_trinh, bai_giang, chuyen_khao, tham_khao, hoc_lieu_so hoặc de_cuong_hoc_phan'
          );
        }
        if (!code) reasons.push('Thiếu mã tài liệu');
        else if (existingCodes.has(code) || seenCodes.has(code)) reasons.push(`Mã "${code}" đã tồn tại hoặc bị lặp`);

        if (!title) reasons.push('Thiếu tên tài liệu');
        if (!editorName) reasons.push('Thiếu họ tên Chủ biên');
        if (Number.isNaN(publishYear) || publishYear < 1990 || publishYear > 2100) {
          reasons.push('Năm xuất bản/biên soạn không hợp lệ');
        }

        let unitId = null;
        let unitName = '';
        if (raw.unitCode) {
          const u = unitMap.get(raw.unitCode.toUpperCase());
          if (!u) reasons.push(`Mã đơn vị "${raw.unitCode}" không tồn tại`);
          else {
            unitId = u._id;
            unitName = u.name;
          }
        }

        const pageCount = raw.pageCount === '' ? 0 : Number(raw.pageCount);
        const budget = raw.budget === '' ? 0 : Number(raw.budget);
        const credits = raw.credits === '' ? null : Number(raw.credits);
        if (Number.isNaN(pageCount) || pageCount < 0) reasons.push('Số trang phải >= 0');
        if (Number.isNaN(budget) || budget < 0) reasons.push('Kinh phí phải >= 0');
        if (credits !== null && (Number.isNaN(credits) || credits < 0)) reasons.push('Số tín chỉ phải >= 0');

        if (reasons.length > 0) return { ok: false, reasons };

        seenCodes.add(code);
        return {
          ok: true,
          data: {
            materialType,
            code,
            title,
            unitId,
            unitName,
            publishYear,
            courseCode: raw.courseCode || '',
            courseName: raw.courseName || '',
            credits,
            isbn: raw.isbn || '',
            pageCount,
            budget,
            members: [{ fullName: editorName, unitName, role: 'chu_bien' }],
          },
        };
      },
    });

    sendSuccess(res, { data: preview });
  })
);

router.post(
  '/excel/import',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (rows.length === 0) throw new ApiError(400, 'Không có dòng hợp lệ để nhập.');

    const docs = rows.map((r) => ({
      ...r,
      code: String(r.code).toUpperCase(),
      titleNormalized: normalizeVietnamese(r.title),
      editorNameNormalized: normalizeVietnamese(r.members?.[0]?.fullName || ''),
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    }));

    const inserted = await TeachingMaterial.insertMany(docs, { ordered: false });

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M07',
      summary: `Nhập thành công ${inserted.length} tài liệu giảng dạy từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${inserted.length} tài liệu giảng dạy.`,
      data: { importedCount: inserted.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, materialType, unitId, publishYear } = req.query;
    const filters = {};
    if (materialType) filters.materialType = materialType;
    if (unitId) filters.unitId = unitId;
    if (publishYear) filters.publishYear = Number(publishYear);

    const query = materialRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
    });

    const rawItems = await TeachingMaterial.find(query)
      .populate('unitId', 'code name')
      .sort({ publishYear: -1, createdAt: -1 })
      .limit(5000)
      .lean();
    const items = maskListForUser(rawItems, req.user);

    const buffer = await buildExcelBuffer({
      sheetName: 'TaiLieuGiangDay_VHB',
      reportTitle: 'BÁO CÁO DANH MỤC GIÁO TRÌNH, BÀI GIẢNG, HỌC LIỆU SỐ VÀ SÁCH CHUYÊN KHẢO',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'typeLabel', header: 'Loại tài liệu', width: 20 },
        { key: 'code', header: 'Mã số', width: 22 },
        { key: 'title', header: 'Tên tài liệu giảng dạy', width: 44 },
        { key: 'editors', header: 'Chủ biên / Biên soạn', width: 30 },
        { key: 'unitName', header: 'Đơn vị biên soạn', width: 26 },
        { key: 'publishYear', header: 'Năm', width: 10 },
        { key: 'courseOrIsbn', header: 'Học phần / ISBN', width: 26 },
        { key: 'pageCount', header: 'Số trang', width: 12 },
        { key: 'gradeLabel', header: 'Xếp loại HĐ', width: 24 },
      ],
      rows: items.map((m, i) => ({
        stt: i + 1,
        typeLabel: TYPE_LABELS[m.materialType] || m.materialType,
        code: m.code,
        title: m.title,
        editors: (m.members || []).map((x) => x.fullName).join(', '),
        unitName: m.unitId?.name || '',
        publishYear: m.publishYear,
        courseOrIsbn: m.courseCode ? `${m.courseCode} - ${m.courseName}` : m.isbn || '',
        pageCount: m.pageCount ?? '',
        gradeLabel: m.councilEvaluation?.gradeLabel || '',
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_Tai_Lieu_Giang_Day_VHB.xlsx"');
    return res.send(buffer);
  })
);

// ================= CRUD FORM F04 (THANG ĐIỂM GIÁO TRÌNH MỤC 7) =================

const snapshotZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên thành viên'),
  code: z.string().optional().default(''),
  academicDegree: z.string().optional().default(''),
  unitName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  role: z.string().trim().min(1),
  score: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0).max(100).nullable().optional()
  ),
  comment: z.string().optional().default(''),
});

const materialBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã tài liệu'),
    materialType: z.enum(MATERIAL_TYPES),
    title: z.string().trim().min(3, 'Vui lòng nhập tên tài liệu'),
    unitId: z.string().nullable().optional(),
    members: z.array(snapshotZod).min(1, 'Cần ít nhất 1 thành viên biên soạn (Chủ biên)'),
    publishYear: z.coerce.number().int().min(1990).max(2100),
    startDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    endDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    pageCount: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : Number(v)), z.number().min(0)),
    budget: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : Number(v)), z.number().min(0)),
    status: z.enum(MATERIAL_STATUSES).default('dang_bien_soan'),

    // Trường nhánh Giáo trình / Bài giảng
    language: z.enum(MATERIAL_LANGUAGES).optional().default('tieng_viet'),
    editionType: z.enum(EDITION_TYPES).optional().default('lan_dau'),
    courseCode: z.string().trim().optional().default(''),
    courseName: z.string().trim().optional().default(''),
    credits: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().min(0).nullable().optional()
    ),
    majorName: z.string().trim().optional().default(''),
    managingFaculty: z.string().trim().optional().default(''),
    councilEvaluation: z
      .object({
        decisionNumber: z.string().optional().default(''),
        decisionDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
        members: z.array(snapshotZod).optional().default([]),
        averageScore: z.preprocess(
          (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
          z.number().min(0).max(100).nullable().optional()
        ),
        gradeCode: z.string().optional().default(''),
        gradeLabel: z.string().optional().default(''),
        notes: z.string().optional().default(''),
      })
      .optional(),

    // Trường nhánh Sách chuyên khảo / tham khảo
    isbn: z.string().trim().optional().default(''),
    publisher: z.string().trim().optional().default(''),
    editionNumber: z.preprocess((v) => (v === '' || v === null || v === undefined ? 1 : Number(v)), z.number().min(1)),
    formatType: z.enum(FORMAT_TYPES).optional().default('ban_giay'),
    field: z.string().trim().optional().default(''),
    appliedSpecialty: z.string().trim().optional().default(''),
    summary: z.string().trim().optional().default(''),

    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Ngày kết thúc không được trước ngày bắt đầu.',
      });
    }
    const chiefEditors = (data.members || []).filter((m) => m.role === 'chu_bien');
    if (chiefEditors.length < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['members'],
        message: 'Tài liệu cần ít nhất 01 Chủ biên.',
      });
    }
  });

// Áp dụng thang xếp loại riêng cho Giáo trình / Bài giảng (Mục 7: teaching_material)
const normalizeTeachingCouncil = (council) => {
  if (!council) return undefined;
  const next = { ...council };
  const autoAvg = computeCouncilAverageFromMembers(next.members);
  if (autoAvg !== null) {
    next.averageScore = autoAvg;
  }
  if (next.averageScore !== null && next.averageScore !== undefined) {
    const suggested = suggestEvaluationGrade(next.averageScore, 'teaching_material');
    if (suggested) {
      next.gradeCode = suggested.code;
      if (!next.gradeLabel) next.gradeLabel = suggested.label;
    }
  }
  return next;
};

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, materialType, status, unitId, publishYear, includeDeleted } = req.query;
    const filters = {};
    if (materialType) filters.materialType = materialType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;
    if (publishYear) filters.publishYear = Number(publishYear);

    const result = await materialRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { publishYear: -1, updatedAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
      viewScope: req.query.viewScope,
    });
    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: materialBodySchema }),
  asyncHandler(async (req, res) => {
    const payload = {
      ...req.body,
      code: req.body.code.toUpperCase(),
      unitId: req.body.unitId || null,
      councilEvaluation: normalizeTeachingCouncil(req.body.councilEvaluation),
    };
    assertValidTeachingMaterialLifecycle(null, payload);

    const conflicts = detectCouncilMemberConflicts(payload.members, payload.councilEvaluation?.members);
    const created = await materialRepo.create(payload, req.user.sub);

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M07',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm ${TYPE_LABELS[created.materialType]} "${created.title}" (${created.code})`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message:
        conflicts.length > 0
          ? `Đã lưu tài liệu. Cảnh báo xung đột: Phát hiện ${conflicts.length} thành viên hội đồng trùng nhóm biên soạn.`
          : 'Lưu tài liệu giảng dạy thành công.',
      data: created,
      meta: conflicts.length > 0 ? { councilConflicts: conflicts.map((c) => c.fullName) } : null,
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: materialBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const payload = {
      ...rest,
      code: rest.code.toUpperCase(),
      unitId: rest.unitId || null,
      councilEvaluation: normalizeTeachingCouncil(rest.councilEvaluation),
    };

    const currentDoc = await materialRepo.findByIdOrFail(req.params.id, { lean: true });
    assertValidTeachingMaterialLifecycle(currentDoc, payload);
    await assertConversionLockedStatusNotRegressed({
      recordDoc: currentDoc,
      nextStatus: payload.status,
      eligibleStatuses: ['da_nghiem_thu', 'da_xuat_ban'],
    });

    const updated = await materialRepo.updateById(req.params.id, payload, {
      actorId: req.user.sub,
      expectedUpdatedAt,
    });

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M07',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật ${TYPE_LABELS[updated.materialType]} "${updated.title}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });

    sendSuccess(res, { message: 'Cập nhật tài liệu giảng dạy thành công.', data: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await materialRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M07',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: true,
    });
    const deleted = await materialRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M07',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm tài liệu giảng dạy "${deleted.title}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa tài liệu giảng dạy.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await materialRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await materialRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M07',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M07',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục tài liệu giảng dạy "${restored.title}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục tài liệu giảng dạy.', data: restored });
  })
);

export default router;
