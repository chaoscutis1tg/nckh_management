import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import {
  assertValidEventLifecycle,
  assertValidIpAssetLifecycle,
} from '../../shared/services/lifecycle.service.js';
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
import { resolveContributorGroupFilter } from '../../shared/utils/contributorFilter.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import { IP_STATUSES, IP_TYPES, IpAsset } from './ipAsset.model.js';
import { Event, EVENT_STATUSES, EVENT_TYPES } from './event.model.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER));

const ipRepo = new BaseRepository(IpAsset, {
  defaultSearchFields: ['nameNormalized', 'authorsNormalized', 'code', 'applicationNumber', 'certificateNumber'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['authors.personId'],
    normalizedNameFields: ['authorsNormalized'],
    rawNameFields: ['authors.fullName'],
  },
});

const eventRepo = new BaseRepository(Event, {
  defaultSearchFields: ['nameNormalized', 'code', 'location', 'organizer'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['participants.personId'],
    rawNameFields: ['participants.fullName'],
  },
});

const IP_TYPE_LABELS = {
  sang_che: 'Bằng độc quyền sáng chế',
  giai_phap_huu_ich: 'Giải pháp hữu ích',
  kieu_dang_cong_nghiep: 'Kiểu dáng công nghiệp',
  nhan_hieu: 'Nhãn hiệu',
  quyen_tac_gia: 'Quyền tác giả / Phần mềm',
};

const EVENT_TYPE_LABELS = {
  trien_lam: 'Triển lãm KHCN',
  hoi_thao: 'Hội thảo khoa học',
  hoi_nghi: 'Hội nghị chuyên đề',
  toa_dam: 'Tọa đàm học thuật',
};

const snapshotZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên'),
  code: z.string().optional().default(''),
  academicDegree: z.string().optional().default(''),
  unitName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  role: z.string().trim().min(1),
});

// ================= PHẦN 1: SỞ HỮU TRÍ TUỆ (FORM F05 - ipAssets) =================

const IP_EXCEL_COLUMNS = [
  { key: 'ipType', header: 'Loại SHTT* (sang_che/giai_phap_huu_ich/quyen_tac_gia...)', width: 34 },
  { key: 'code', header: 'Mã SHTT* (VD: SH-CNTT-2026-001)', width: 26 },
  { key: 'name', header: 'Tên sáng chế / tài sản SHTT*', width: 42 },
  { key: 'authorName', header: 'Tác giả chính*', width: 26 },
  { key: 'unitCode', header: 'Mã đơn vị (VD: CNTT)', width: 18 },
  { key: 'applicationNumber', header: 'Số đơn đăng ký', width: 20 },
  { key: 'certificateNumber', header: 'Số văn bằng / GCN', width: 20 },
  { key: 'publishYear', header: 'Năm nộp / cấp*', width: 16 },
  { key: 'ownerName', header: 'Chủ sở hữu', width: 30 },
  { key: 'status', header: 'Trạng thái (da_nop_don/da_cap_bang...)', width: 24 },
];

router.get(
  '/assets/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const code = await suggestNextCodeForModel(IpAsset, {
      prefix: 'SH',
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

router.get(
  '/assets/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'SoHuuTriTue_F05',
      columns: IP_EXCEL_COLUMNS,
      rows: [
        {
          ipType: 'quyen_tac_gia',
          code: 'SH-CNTT-2026-010',
          name: 'Phần mềm tự động đối soát minh chứng và quy đổi giờ nghiên cứu khoa học',
          authorName: 'TS. Nguyễn Văn An',
          unitCode: 'CNTT',
          applicationNumber: '2026-QTG-0812',
          certificateNumber: '4821/2026/QTG',
          publishYear: '2026',
          ownerName: 'Trường Đại học Victoria Hòa Bình',
          status: 'da_cap_bang',
        },
      ],
      instruction:
        '1. Loại SHTT nhận: sang_che, giai_phap_huu_ich, kieu_dang_cong_nghiep, nhan_hieu, quyen_tac_gia.\n2. Trạng thái nhận: da_nop_don, chap_nhan_hop_le, tham_dinh_noi_dung, da_cap_bang, tu_choi_huy.',
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_So_Huu_Tri_Tue_VHB.xlsx"');
    return res.send(buffer);
  })
);

router.post(
  '/assets/excel/preview',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  uploadExcelMemory.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'Vui lòng chọn tệp Excel (.xlsx).');

    const [units, existingDocs] = await Promise.all([
      Unit.find({ deletedAt: null }).select('_id code name').lean(),
      IpAsset.find({}).select('code').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seenCodes = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: IP_EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const ipType = raw.ipType?.toLowerCase();
        const code = raw.code?.toUpperCase();
        const name = raw.name?.trim();
        const authorName = raw.authorName?.trim();
        const publishYear = Number(raw.publishYear || new Date().getFullYear());
        const status = raw.status?.toLowerCase() || 'da_nop_don';

        if (!IP_TYPES.includes(ipType)) reasons.push('Loại SHTT không hợp lệ');
        if (!code) reasons.push('Thiếu mã SHTT');
        else if (existingCodes.has(code) || seenCodes.has(code)) reasons.push(`Mã "${code}" đã tồn tại hoặc bị lặp`);
        if (!name) reasons.push('Thiếu tên tài sản SHTT');
        if (!authorName) reasons.push('Thiếu tác giả chính');
        if (!IP_STATUSES.includes(status)) reasons.push(`Trạng thái "${raw.status}" không hợp lệ`);
        if (Number.isNaN(publishYear) || publishYear < 1990 || publishYear > 2100) reasons.push('Năm không hợp lệ');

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

        if (reasons.length > 0) return { ok: false, reasons };

        seenCodes.add(code);
        return {
          ok: true,
          data: {
            ipType,
            code,
            name,
            unitId,
            unitName,
            applicationNumber: raw.applicationNumber || '',
            certificateNumber: raw.certificateNumber || '',
            publishYear,
            ownerName: raw.ownerName || 'Trường Đại học Victoria Hòa Bình',
            status,
            authors: [{ fullName: authorName, unitName, role: 'tac_gia_chinh' }],
          },
        };
      },
    });

    sendSuccess(res, { data: preview });
  })
);

router.post(
  '/assets/excel/import',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (rows.length === 0) throw new ApiError(400, 'Không có dòng hợp lệ để nhập.');

    const docs = rows.map((r) => ({
      ...r,
      code: String(r.code).toUpperCase(),
      nameNormalized: normalizeVietnamese(r.name),
      authorsNormalized: normalizeVietnamese(r.authors?.[0]?.fullName || ''),
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    }));

    const inserted = await IpAsset.insertMany(docs, { ordered: false });
    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M08',
      summary: `Nhập thành công ${inserted.length} hồ sơ Sở hữu trí tuệ từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${inserted.length} hồ sơ Sở hữu trí tuệ.`,
      data: { importedCount: inserted.length },
    });
  })
);

router.get(
  '/assets/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, ipType, status, unitId } = req.query;
    const filters = {};
    if (ipType) filters.ipType = ipType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;

    const query = ipRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
    });

    const items = await IpAsset.find(query).populate('unitId', 'code name').sort({ publishYear: -1 }).limit(5000).lean();

    const buffer = await buildExcelBuffer({
      sheetName: 'SoHuuTriTue_VHB',
      reportTitle: 'BÁO CÁO DANH MỤC ĐƠN ĐĂNG KÝ VÀ VĂN BẰNG SỞ HỮU TRÍ TUỆ',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã SHTT', width: 20 },
        { key: 'name', header: 'Tên tài sản Sở hữu trí tuệ', width: 42 },
        { key: 'typeLabel', header: 'Phân loại', width: 24 },
        { key: 'applicationNumber', header: 'Số đơn', width: 18 },
        { key: 'certificateNumber', header: 'Số văn bằng', width: 18 },
        { key: 'ownerName', header: 'Chủ sở hữu', width: 28 },
        { key: 'authors', header: 'Nhóm tác giả', width: 28 },
        { key: 'publishYear', header: 'Năm', width: 10 },
      ],
      rows: items.map((x, i) => ({
        stt: i + 1,
        code: x.code,
        name: x.name,
        typeLabel: IP_TYPE_LABELS[x.ipType] || x.ipType,
        applicationNumber: x.applicationNumber || '',
        certificateNumber: x.certificateNumber || '',
        ownerName: x.ownerName || '',
        authors: (x.authors || []).map((a) => a.fullName).join(', '),
        publishYear: x.publishYear,
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_So_Huu_Tri_Tue_VHB.xlsx"');
    return res.send(buffer);
  })
);

const ipBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã SHTT'),
    name: z.string().trim().min(3, 'Vui lòng nhập tên tài sản SHTT'),
    ipType: z.enum(IP_TYPES),
    applicationNumber: z.string().trim().optional().default(''),
    certificateNumber: z.string().trim().optional().default(''),
    filingDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    grantDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    publishYear: z.coerce.number().int().min(1990).max(2100),
    ownerName: z.string().trim().optional().default('Trường Đại học Victoria Hòa Bình'),
    unitId: z.string().nullable().optional(),
    authors: z.array(snapshotZod).min(1, 'Cần ít nhất 1 tác giả SHTT'),
    status: z.enum(IP_STATUSES).default('da_nop_don'),
    summary: z.string().trim().optional().default(''),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.filingDate && data.grantDate && data.grantDate < data.filingDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['grantDate'],
        message: 'Ngày cấp văn bằng không được trước ngày nộp đơn.',
      });
    }
  });

router.get(
  '/assets',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, ipType, status, unitId, contributorGroup, viewScope, includeDeleted } = req.query;
    const filters = {};
    if (ipType) filters.ipType = ipType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['authors'],
      user: req.user,
      unitId,
    });

    const result = await ipRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      extraClauses,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { publishYear: -1, updatedAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
      viewScope,
    });
    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/assets',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: ipBodySchema }),
  asyncHandler(async (req, res) => {
    assertValidIpAssetLifecycle(null, req.body);
    const created = await ipRepo.create(
      { ...req.body, code: req.body.code.toUpperCase(), unitId: req.body.unitId || null },
      req.user.sub
    );
    await recordAudit(req, {
      action: 'CREATE',
      module: 'M08',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm hồ sơ SHTT "${created.name}" (${created.code})`,
    });
    sendSuccess(res, { statusCode: 201, message: 'Lưu hồ sơ Sở hữu trí tuệ thành công.', data: created });
  })
);

router.patch(
  '/assets/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: ipBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const currentDoc = await ipRepo.findByIdOrFail(req.params.id, { lean: true });
    assertValidIpAssetLifecycle(currentDoc, rest);
    await assertConversionLockedStatusNotRegressed({
      recordDoc: currentDoc,
      nextStatus: rest.status,
      eligibleStatuses: ['da_cap_bang'],
    });
    const updated = await ipRepo.updateById(
      req.params.id,
      { ...rest, code: rest.code.toUpperCase(), unitId: rest.unitId || null },
      { actorId: req.user.sub, expectedUpdatedAt }
    );
    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M08',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật hồ sơ SHTT "${updated.name}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });
    sendSuccess(res, { message: 'Cập nhật hồ sơ SHTT thành công.', data: updated });
  })
);

router.delete(
  '/assets/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await ipRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M08',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: true,
    });
    const deleted = await ipRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M08',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm hồ sơ SHTT "${deleted.name}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa hồ sơ SHTT.' });
  })
);

router.post(
  '/assets/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await ipRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await ipRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M08',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M08',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục hồ sơ SHTT "${restored.name}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục hồ sơ SHTT.', data: restored });
  })
);

// ================= PHẦN 2: TRIỂN LÃM & HỘI THẢO (FORM F06 - events) =================

router.get(
  '/events/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const code = await suggestNextCodeForModel(Event, {
      prefix: 'SK',
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

const EVENT_EXCEL_COLUMNS = [
  { key: 'code', header: 'Mã sự kiện* (VD: SK-CNTT-2026-005)', width: 26 },
  { key: 'name', header: 'Tên Triển lãm / Hội thảo*', width: 42 },
  { key: 'eventType', header: 'Loại (trien_lam/hoi_thao/toa_dam)', width: 26 },
  { key: 'level', header: 'Cấp tổ chức (VD: Cấp Trường)', width: 24 },
  { key: 'organizer', header: 'Đơn vị tổ chức', width: 28 },
  { key: 'unitCode', header: 'Mã đơn vị VHB (VD: CNTT)', width: 20 },
  { key: 'eventYear', header: 'Năm tổ chức* (VD: 2026)', width: 18 },
  { key: 'location', header: 'Địa điểm tổ chức', width: 26 },
  { key: 'exhibitedProducts', header: 'Sản phẩm trưng bày', width: 36 },
];

router.get(
  '/events/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'TrienLamHoiThao_F06',
      columns: EVENT_EXCEL_COLUMNS,
      rows: [
        {
          code: 'SK-CNTT-2026-009',
          name: 'Hội thảo Khoa học Chuyển đổi số & Trí tuệ Nhân tạo VHB 2026',
          eventType: 'hoi_thao',
          level: 'Cấp Trường',
          organizer: 'Khoa Công nghệ Thông tin – ĐH Victoria Hòa Bình',
          unitCode: 'CNTT',
          eventYear: '2026',
          location: 'Hội trường A1 – ĐH Victoria Hòa Bình',
          exhibitedProducts: 'Hệ thống nhận diện tài liệu học thuật thông minh',
        },
      ],
      instruction:
        '1. Mã sự kiện không được trùng.\n2. Loại sự kiện nhận: trien_lam, hoi_thao, toa_dam, khac.',
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Trien_Lam_Hoi_Thao_VHB.xlsx"');
    return res.send(buffer);
  })
);

router.post(
  '/events/excel/preview',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  uploadExcelMemory.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new ApiError(400, 'Vui lòng chọn tệp Excel (.xlsx).');
    const [units, existingDocs] = await Promise.all([
      Unit.find({ deletedAt: null }).select('_id code').lean(),
      Event.find({}).select('code').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u._id]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seen = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: EVENT_EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const code = (raw.code || '').toUpperCase();
        if (!code) reasons.push('Thiếu mã sự kiện');
        else if (existingCodes.has(code) || seen.has(code)) reasons.push(`Trùng mã sự kiện "${code}"`);

        if (!raw.name || raw.name.length < 3) reasons.push('Thiếu tên sự kiện');
        const eventType = raw.eventType || 'trien_lam';
        if (!EVENT_TYPES.includes(eventType)) reasons.push(`Loại sự kiện "${eventType}" không hợp lệ`);

        const eventYear = Number(raw.eventYear || new Date().getFullYear());
        if (Number.isNaN(eventYear) || eventYear < 2000 || eventYear > 2100) {
          reasons.push('Năm tổ chức không hợp lệ');
        }

        const unitId = raw.unitCode ? unitMap.get(raw.unitCode.toUpperCase()) || null : null;
        if (reasons.length > 0) return { ok: false, reasons };
        seen.add(code);

        return {
          ok: true,
          data: {
            code,
            name: raw.name,
            eventType,
            level: raw.level || 'Cấp Trường',
            organizer: raw.organizer || 'Trường Đại học Victoria Hòa Bình',
            unitId,
            eventYear,
            location: raw.location || '',
            exhibitedProducts: raw.exhibitedProducts || '',
            status: 'da_ket_thuc',
          },
        };
      },
    });
    sendSuccess(res, { data: preview });
  })
);

router.post(
  '/events/excel/import',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) throw new ApiError(400, 'Không có dòng hợp lệ để nhập.');

    const created = [];
    for (const item of rows) {
      const doc = await eventRepo.create(item, req.user.sub);
      created.push(doc);
    }

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M08',
      summary: `Nhập ${created.length} sự kiện triển lãm/hội thảo từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${created.length} sự kiện triển lãm/hội thảo.`,
      data: { importedCount: created.length },
    });
  })
);

router.get(
  '/events/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, eventType, unitId } = req.query;
    const filters = {};
    if (eventType) filters.eventType = eventType;
    if (unitId) filters.unitId = unitId;

    const query = eventRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
    });

    const items = await Event.find(query).populate('unitId', 'code name').sort({ eventYear: -1 }).limit(5000).lean();

    const buffer = await buildExcelBuffer({
      sheetName: 'TrienLamHoiThao_VHB',
      reportTitle: 'BÁO CÁO HOẠT ĐỘNG TRIỂN LÃM, HỘI THẢO VÀ SỰ KIỆN KHOA HỌC CÔNG NGHỆ',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã sự kiện', width: 20 },
        { key: 'name', header: 'Tên Triển lãm / Hội thảo', width: 42 },
        { key: 'typeLabel', header: 'Loại sự kiện', width: 22 },
        { key: 'level', header: 'Cấp tổ chức', width: 20 },
        { key: 'organizer', header: 'Đơn vị tổ chức', width: 28 },
        { key: 'location', header: 'Địa điểm', width: 24 },
        { key: 'exhibitedProducts', header: 'Sản phẩm trưng bày', width: 36 },
        { key: 'eventYear', header: 'Năm', width: 10 },
      ],
      rows: items.map((ev, i) => ({
        stt: i + 1,
        code: ev.code,
        name: ev.name,
        typeLabel: EVENT_TYPE_LABELS[ev.eventType] || ev.eventType,
        level: ev.level,
        organizer: ev.organizer,
        location: ev.location,
        exhibitedProducts: ev.exhibitedProducts,
        eventYear: ev.eventYear,
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_Trien_Lam_Hoi_Thao_VHB.xlsx"');
    return res.send(buffer);
  })
);

const eventBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã sự kiện'),
    name: z.string().trim().min(3, 'Vui lòng nhập tên triển lãm / hội thảo'),
    eventType: z.enum(EVENT_TYPES).default('trien_lam'),
    level: z.string().trim().min(1, 'Vui lòng chọn cấp sự kiện'),
    organizer: z.string().trim().optional().default('Trường Đại học Victoria Hòa Bình'),
    unitId: z.string().nullable().optional(),
    eventYear: z.coerce.number().int().min(1990).max(2100),
    startDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    endDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    location: z.string().trim().optional().default(''),
    participants: z.array(snapshotZod).optional().default([]),
    exhibitedProducts: z.string().trim().optional().default(''),
    status: z.enum(EVENT_STATUSES).default('da_ket_thuc'),
    summary: z.string().trim().optional().default(''),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.startDate && data.endDate && data.endDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'Ngày kết thúc sự kiện không được trước ngày bắt đầu.',
      });
    }
  });

router.get(
  '/events',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, eventType, status, unitId, contributorGroup, viewScope, includeDeleted } = req.query;
    const filters = {};
    if (eventType) filters.eventType = eventType;
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['participants'],
      user: req.user,
      unitId,
    });

    const result = await eventRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      extraClauses,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { eventYear: -1, updatedAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
      viewScope,
    });
    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/events',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: eventBodySchema }),
  asyncHandler(async (req, res) => {
    assertValidEventLifecycle(null, req.body);
    const created = await eventRepo.create(
      { ...req.body, code: req.body.code.toUpperCase(), unitId: req.body.unitId || null },
      req.user.sub
    );
    await recordAudit(req, {
      action: 'CREATE',
      module: 'M08',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm sự kiện/triển lãm "${created.name}" (${created.code})`,
    });
    sendSuccess(res, { statusCode: 201, message: 'Lưu hồ sơ Triển lãm / Hội thảo thành công.', data: created });
  })
);

router.patch(
  '/events/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: eventBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const currentDoc = await eventRepo.findByIdOrFail(req.params.id, { lean: true });
    assertValidEventLifecycle(currentDoc, rest);
    const updated = await eventRepo.updateById(
      req.params.id,
      { ...rest, code: rest.code.toUpperCase(), unitId: rest.unitId || null },
      { actorId: req.user.sub, expectedUpdatedAt }
    );
    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M08',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật sự kiện/triển lãm "${updated.name}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });
    sendSuccess(res, { message: 'Cập nhật hồ sơ sự kiện thành công.', data: updated });
  })
);

router.delete(
  '/events/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await eventRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M08',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: false,
    });
    const deleted = await eventRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M08',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm sự kiện/triển lãm "${deleted.name}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa hồ sơ sự kiện.' });
  })
);

router.post(
  '/events/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await eventRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await eventRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M08',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M08',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục sự kiện/triển lãm "${restored.name}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục hồ sơ sự kiện.', data: restored });
  })
);

export default router;
