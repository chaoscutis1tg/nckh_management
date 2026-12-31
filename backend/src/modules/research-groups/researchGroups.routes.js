import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { assertValidResearchGroupLifecycle } from '../../shared/services/lifecycle.service.js';
import {
  cascadeAfterRecordRestore,
  cascadeBeforeGenericRecordSoftDelete,
} from '../../shared/services/relationalIntegrity.service.js';
import { uploadExcelMemory } from '../../shared/middlewares/excelUpload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { suggestNextCodeForModel } from '../../shared/utils/codeGenerator.js';
import { resolveContributorGroupFilter } from '../../shared/utils/contributorFilter.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  RESEARCH_GROUP_STATUSES,
  RESEARCH_GROUP_TYPES,
  ResearchGroup,
} from './researchGroup.model.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER));
const groupRepo = new BaseRepository(ResearchGroup, {
  defaultSearchFields: ['nameNormalized', 'leaderNameNormalized', 'code', 'researchDirections'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['members.personId'],
    normalizedNameFields: ['leaderNameNormalized'],
    rawNameFields: ['members.fullName'],
  },
});

const GROUP_TYPE_LABELS = {
  nhom_tiem_nang: 'Nhóm nghiên cứu tiềm năng',
  nhom_manh: 'Nhóm nghiên cứu mạnh',
};

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const code = await suggestNextCodeForModel(ResearchGroup, {
      prefix: 'NC',
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

const GROUP_EXCEL_COLUMNS = [
  { key: 'code', header: 'Mã nhóm* (VD: NC-CNTT-2026-005)', width: 24 },
  { key: 'name', header: 'Tên Nhóm Nghiên cứu*', width: 42 },
  { key: 'groupType', header: 'Phân loại* (nhom_tiem_nang/nhom_manh)', width: 30 },
  { key: 'unitCode', header: 'Mã đơn vị (VD: CNTT)', width: 18 },
  { key: 'establishedYear', header: 'Năm thành lập', width: 16 },
  { key: 'leaderName', header: 'Họ tên Trưởng nhóm*', width: 26 },
  { key: 'leaderDegree', header: 'Học vị Trưởng nhóm', width: 18 },
  { key: 'researchDirections', header: 'Hướng nghiên cứu chủ đạo*', width: 44 },
  { key: 'fiveYearPlan', header: 'Kế hoạch 3–5 năm', width: 40 },
];

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'NhomNghienCuu_F08',
      columns: GROUP_EXCEL_COLUMNS,
      rows: [
        {
          code: 'NC-KTQT-2026-002',
          name: 'Nhóm Nghiên cứu Kinh tế Số và Quản trị Chuỗi Cung ứng Bền vững',
          groupType: 'nhom_tiem_nang',
          unitCode: 'KTQT',
          establishedYear: '2026',
          leaderName: 'PGS.TS. Trần Thị Minh Châu',
          leaderDegree: 'Phó Giáo sư, Tiến sĩ',
          researchDirections: 'Kinh tế số; Chuyển đổi xanh; Tài chính doanh nghiệp vừa và nhỏ.',
          fiveYearPlan: 'Công bố 04 bài báo quốc tế Scopus và chủ trì 02 đề tài cấp Tỉnh giai đoạn 2026–2030.',
        },
      ],
      instruction:
        '1. Mã nhóm không được trùng.\n2. Phân loại nhận: nhom_tiem_nang hoặc nhom_manh.\n3. Mỗi nhóm bắt buộc có Họ tên Trưởng nhóm và Hướng nghiên cứu chủ đạo.',
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Nhom_Nghien_Cuu_VHB.xlsx"');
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
      ResearchGroup.find({}).select('code').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seen = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: GROUP_EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const code = (raw.code || '').toUpperCase();
        if (!code) reasons.push('Thiếu mã nhóm nghiên cứu');
        else if (existingCodes.has(code) || seen.has(code)) reasons.push(`Trùng mã nhóm "${code}"`);

        if (!raw.name || raw.name.length < 3) reasons.push('Thiếu tên nhóm nghiên cứu');
        const groupType = raw.groupType || 'nhom_tiem_nang';
        if (!RESEARCH_GROUP_TYPES.includes(groupType)) {
          reasons.push(`Phân loại nhóm "${groupType}" không hợp lệ`);
        }
        if (!raw.leaderName) reasons.push('Thiếu họ tên Trưởng nhóm');
        if (!raw.researchDirections) reasons.push('Thiếu hướng nghiên cứu chủ đạo');

        const unitObj = raw.unitCode ? unitMap.get(raw.unitCode.toUpperCase()) || null : null;
        if (reasons.length > 0) return { ok: false, reasons };
        seen.add(code);

        return {
          ok: true,
          data: {
            code,
            name: raw.name,
            groupType,
            unitId: unitObj?._id || null,
            establishedYear: Number(raw.establishedYear) || new Date().getFullYear(),
            members: [
              {
                fullName: raw.leaderName,
                academicDegree: raw.leaderDegree || '',
                unitName: unitObj?.name || '',
                role: 'truong_nhom',
              },
            ],
            researchDirections: raw.researchDirections,
            fiveYearPlan: raw.fiveYearPlan || '',
            status: 'dang_hoat_dong',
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
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) throw new ApiError(400, 'Không có dòng hợp lệ để nhập.');

    const created = [];
    for (const item of rows) {
      const doc = await groupRepo.create(item, req.user.sub);
      created.push(doc);
    }

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M09',
      summary: `Nhập ${created.length} nhóm nghiên cứu từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${created.length} nhóm nghiên cứu.`,
      data: { importedCount: created.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, groupType, status, unitId } = req.query;
    const filters = {};
    if (groupType) filters.groupType = groupType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;

    const query = groupRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
    });

    const items = await ResearchGroup.find(query)
      .populate('unitId', 'code name')
      .sort({ establishedYear: -1, createdAt: -1 })
      .limit(5000)
      .lean();

    const buffer = await buildExcelBuffer({
      sheetName: 'NhomNghienCuu_M09',
      reportTitle: 'BÁO CÁO DANH SÁCH CÁC NHÓM NGHIÊN CỨU TIỀM NĂNG VÀ NHÓM NGHIÊN CỨU MẠNH',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã nhóm', width: 20 },
        { key: 'name', header: 'Tên Nhóm Nghiên cứu', width: 38 },
        { key: 'typeLabel', header: 'Phân loại', width: 26 },
        { key: 'leader', header: 'Trưởng nhóm', width: 26 },
        { key: 'memberCount', header: 'Số TV', width: 10 },
        { key: 'unitName', header: 'Đơn vị chủ trì', width: 28 },
        { key: 'establishedYear', header: 'Năm TL', width: 10 },
        { key: 'researchDirections', header: 'Hướng nghiên cứu chủ đạo', width: 42 },
      ],
      rows: items.map((g, i) => {
        const leader = (g.members || []).find((m) => m.role === 'truong_nhom');
        return {
          stt: i + 1,
          code: g.code,
          name: g.name,
          typeLabel: GROUP_TYPE_LABELS[g.groupType] || g.groupType,
          leader: leader ? [leader.academicDegree, leader.fullName].filter(Boolean).join(' ') : '',
          memberCount: (g.members || []).length,
          unitName: g.unitId?.name || '',
          establishedYear: g.establishedYear,
          researchDirections: g.researchDirections || '',
        };
      }),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_Nhom_Nghien_Cuu_VHB.xlsx"');
    return res.send(buffer);
  })
);

const snapshotZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên thành viên'),
  code: z.string().optional().default(''),
  academicDegree: z.string().optional().default(''),
  unitName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  role: z.string().trim().min(1),
});

const groupBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã nhóm nghiên cứu'),
    name: z.string().trim().min(3, 'Vui lòng nhập tên nhóm nghiên cứu'),
    groupType: z.enum(RESEARCH_GROUP_TYPES).default('nhom_tiem_nang'),
    unitId: z.string().nullable().optional(),
    establishedYear: z.coerce.number().int().min(1990).max(2100),
    decisionNumber: z.string().trim().optional().default(''),
    decisionDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    members: z.array(snapshotZod).min(1, 'Nhóm nghiên cứu cần ít nhất 1 thành viên (Trưởng nhóm)'),
    researchDirections: z.string().trim().min(3, 'Vui lòng nhập hướng nghiên cứu chủ đạo'),
    fiveYearPlan: z.string().trim().optional().default(''),
    keyOutputsNote: z.string().trim().optional().default(''),
    status: z.enum(RESEARCH_GROUP_STATUSES).default('dang_hoat_dong'),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const leaders = (data.members || []).filter((m) => m.role === 'truong_nhom');
    if (leaders.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['members'],
        message: 'Nhóm nghiên cứu bắt buộc phải có đúng 01 Trưởng nhóm.',
      });
    }
  });

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, groupType, status, unitId, contributorGroup, viewScope, includeDeleted } = req.query;
    const filters = {};
    if (groupType) filters.groupType = groupType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['members'],
      user: req.user,
      unitId,
    });

    const result = await groupRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      extraClauses,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { establishedYear: -1, updatedAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
      viewScope,
    });
    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: groupBodySchema }),
  asyncHandler(async (req, res) => {
    assertValidResearchGroupLifecycle(null, req.body);
    const created = await groupRepo.create(
      { ...req.body, code: req.body.code.toUpperCase(), unitId: req.body.unitId || null },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M09',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thành lập ${GROUP_TYPE_LABELS[created.groupType]} "${created.name}" (${created.code})`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Lưu hồ sơ Nhóm nghiên cứu thành công.', data: created });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: groupBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const currentDoc = await groupRepo.findByIdOrFail(req.params.id, { lean: true });
    assertValidResearchGroupLifecycle(currentDoc, rest);
    const updated = await groupRepo.updateById(
      req.params.id,
      { ...rest, code: rest.code.toUpperCase(), unitId: rest.unitId || null },
      { actorId: req.user.sub, expectedUpdatedAt }
    );

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M09',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật nhóm nghiên cứu "${updated.name}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });

    sendSuccess(res, { message: 'Cập nhật Nhóm nghiên cứu thành công.', data: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await groupRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M09',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: false,
    });
    const deleted = await groupRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M09',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm nhóm nghiên cứu "${deleted.name}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa Nhóm nghiên cứu.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await groupRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await groupRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M09',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M09',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục nhóm nghiên cứu "${restored.name}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục Nhóm nghiên cứu.', data: restored });
  })
);

export default router;
