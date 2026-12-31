import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import {
  assertValidOfficialDocumentLifecycle,
  resolveOfficialDocumentStatus,
} from '../../shared/services/lifecycle.service.js';
import {
  cascadeAfterRecordRestore,
  cascadeBeforeGenericRecordSoftDelete,
} from '../../shared/services/relationalIntegrity.service.js';
import { uploadExcelMemory } from '../../shared/middlewares/excelUpload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { suggestNextCodeForModel } from '../../shared/utils/codeGenerator.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_ISSUING_LEVELS,
  DOCUMENT_STATUSES,
  OfficialDocument,
} from './document.model.js';

const router = Router();
const docRepo = new BaseRepository(OfficialDocument, {
  defaultSearchFields: ['titleNormalized', 'documentNumber', 'code', 'issuingAgency'],
});

const LEVEL_LABELS = {
  phong: 'Cấp Phòng QLKH&XB',
  truong: 'Cấp Trường',
  bo: 'Cấp Bộ / Ngành',
  nha_nuoc: 'Cấp Nhà nước',
};

const STATUS_LABELS = {
  con_hieu_luc: 'Còn hiệu lực',
  chua_hieu_luc: 'Chưa đến ngày hiệu lực',
  het_hieu_luc: 'Hết hiệu lực',
  bi_thay_the: 'Đã bị thay thế',
};

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const code = await suggestNextCodeForModel(OfficialDocument, {
      prefix: 'VB',
      unitCode: req.query.issuingLevel?.toUpperCase() || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

const DOC_EXCEL_COLUMNS = [
  { key: 'code', header: 'Mã lưu trữ* (VD: VB-TRUONG-2026-005)', width: 26 },
  { key: 'documentNumber', header: 'Số hiệu văn bản* (VD: 120/QĐ-VHB)', width: 26 },
  { key: 'title', header: 'Trích yếu nội dung văn bản*', width: 46 },
  { key: 'issuingLevel', header: 'Cấp ban hành* (phong/truong/bo/nha_nuoc)', width: 28 },
  { key: 'documentCategory', header: 'Thể loại (quyet_dinh/quy_che/thong_tu/huong_dan)', width: 28 },
  { key: 'issuingAgency', header: 'Cơ quan ban hành', width: 30 },
  { key: 'signerName', header: 'Người ký', width: 22 },
  { key: 'issuedDate', header: 'Ngày ban hành* (YYYY-MM-DD)', width: 22 },
];

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'VanBanKHCN_F09',
      columns: DOC_EXCEL_COLUMNS,
      rows: [
        {
          code: 'VB-TRUONG-2026-008',
          documentNumber: '168/QĐ-VHB',
          title: 'Quyết định phê duyệt danh mục nhiệm vụ KHCN cấp Trường đợt 2 năm học 2026–2027',
          issuingLevel: 'truong',
          documentCategory: 'quyet_dinh',
          issuingAgency: 'Trường Đại học Victoria Hòa Bình',
          signerName: 'Hiệu trưởng',
          issuedDate: '2026-10-15',
        },
      ],
      instruction:
        '1. Mã lưu trữ không được trùng.\n2. Cấp ban hành nhận 1 trong 4 giá trị: phong, truong, bo, nha_nuoc.\n3. Ngày ban hành định dạng YYYY-MM-DD (VD: 2026-10-15).',
    });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Van_Ban_KHCN_VHB.xlsx"');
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
    const existingDocs = await OfficialDocument.find({}).select('code').lean();
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seen = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: DOC_EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const code = (raw.code || '').toUpperCase();
        if (!code) reasons.push('Thiếu mã lưu trữ');
        else if (existingCodes.has(code) || seen.has(code)) reasons.push(`Trùng mã lưu trữ "${code}"`);

        if (!raw.documentNumber) reasons.push('Thiếu số hiệu văn bản');
        if (!raw.title || raw.title.length < 3) reasons.push('Thiếu trích yếu nội dung');

        const issuingLevel = (raw.issuingLevel || 'truong').toLowerCase();
        if (!DOCUMENT_ISSUING_LEVELS.includes(issuingLevel)) {
          reasons.push(`Cấp ban hành "${raw.issuingLevel}" không hợp lệ`);
        }

        const parsedDate = raw.issuedDate ? new Date(raw.issuedDate) : null;
        if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
          reasons.push('Ngày ban hành không hợp lệ (cần YYYY-MM-DD)');
        }

        if (reasons.length > 0) return { ok: false, reasons };
        seen.add(code);

        const documentCategory = DOCUMENT_CATEGORIES.includes(raw.documentCategory)
          ? raw.documentCategory
          : 'quyet_dinh';

        return {
          ok: true,
          data: {
            code,
            documentNumber: raw.documentNumber,
            title: raw.title,
            issuingLevel,
            documentCategory,
            issuingAgency: raw.issuingAgency || 'Trường Đại học Victoria Hòa Bình',
            signerName: raw.signerName || '',
            issuedDate: parsedDate.toISOString(),
            effectiveDate: parsedDate.toISOString(),
            status: 'con_hieu_luc',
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
      const doc = await docRepo.create(item, req.user.sub);
      created.push(doc);
    }

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M10',
      summary: `Nhập ${created.length} văn bản quản lý KHCN từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${created.length} văn bản KHCN.`,
      data: { importedCount: created.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, issuingLevel, status, issueYear } = req.query;
    const query = { deletedAt: null };
    if (issuingLevel) query.issuingLevel = issuingLevel;
    if (status) query.status = status;
    if (issueYear) query.issueYear = Number(issueYear);

    if (keyword && String(keyword).trim()) {
      const norm = normalizeVietnamese(keyword);
      const rawEsc = String(keyword).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const normEsc = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { titleNormalized: { $regex: normEsc, $options: 'i' } },
        { documentNumber: { $regex: rawEsc, $options: 'i' } },
        { code: { $regex: rawEsc, $options: 'i' } },
      ];
    }

    const items = await OfficialDocument.find(query)
      .sort({ issuedDate: -1 })
      .limit(5000)
      .lean();

    const buffer = await buildExcelBuffer({
      sheetName: 'VanBanKHCN_M10',
      reportTitle: 'BÁO CÁO DANH MỤC VĂN BẢN QUẢN LÝ KHOA HỌC VÀ CÔNG NGHỆ',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã lưu trữ', width: 20 },
        { key: 'documentNumber', header: 'Số hiệu văn bản', width: 24 },
        { key: 'title', header: 'Trích yếu nội dung', width: 46 },
        { key: 'levelLabel', header: 'Cấp ban hành', width: 22 },
        { key: 'issuingAgency', header: 'Cơ quan ban hành', width: 30 },
        { key: 'issuedDate', header: 'Ngày ban hành', width: 16 },
        { key: 'statusLabel', header: 'Trạng thái hiệu lực', width: 20 },
      ],
      rows: items.map((d, i) => ({
        stt: i + 1,
        code: d.code,
        documentNumber: d.documentNumber,
        title: d.title,
        levelLabel: LEVEL_LABELS[d.issuingLevel] || d.issuingLevel,
        issuingAgency: d.issuingAgency || '',
        issuedDate: d.issuedDate ? new Date(d.issuedDate).toLocaleDateString('vi-VN') : '',
        statusLabel: STATUS_LABELS[d.status] || d.status,
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Muc_Van_Ban_KHCN_VHB.xlsx"');
    return res.send(buffer);
  })
);

const docBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã lưu trữ văn bản'),
    documentNumber: z.string().trim().min(2, 'Vui lòng nhập số hiệu văn bản'),
    title: z.string().trim().min(3, 'Vui lòng nhập trích yếu nội dung'),
    issuingLevel: z.enum(DOCUMENT_ISSUING_LEVELS),
    documentCategory: z.enum(DOCUMENT_CATEGORIES).default('quyet_dinh'),
    issuingAgency: z.string().trim().optional().default('Trường Đại học Victoria Hòa Bình'),
    signerName: z.string().trim().optional().default(''),
    issuedDate: z.coerce.date({ required_error: 'Vui lòng chọn ngày ban hành' }),
    effectiveDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    expirationDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    status: z.enum(DOCUMENT_STATUSES).default('con_hieu_luc'),
    replacedByNote: z.string().trim().optional().default(''),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.effectiveDate && data.expirationDate && data.expirationDate < data.effectiveDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expirationDate'],
        message: 'Ngày hết hiệu lực không được trước ngày bắt đầu hiệu lực.',
      });
    }
  });

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, issuingLevel, documentCategory, status, issueYear, includeDeleted } = req.query;
    const filters = {};
    if (issuingLevel) filters.issuingLevel = issuingLevel;
    if (documentCategory) filters.documentCategory = documentCategory;
    if (status) filters.status = status;
    if (issueYear) filters.issueYear = Number(issueYear);

    const result = await docRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      includeDeleted: includeDeleted === 'true',
      sort: { issuedDate: -1, updatedAt: -1 },
      sortBy: req.query.sortBy,
    });
    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: docBodySchema }),
  asyncHandler(async (req, res) => {
    assertValidOfficialDocumentLifecycle(null, req.body);
    const normalizedStatus = resolveOfficialDocumentStatus(req.body);
    const created = await docRepo.create(
      { ...req.body, status: normalizedStatus, code: req.body.code.toUpperCase() },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M10',
      targetId: created._id,
      targetCode: created.documentNumber,
      summary: `Thêm văn bản "${created.documentNumber}" – ${created.title}`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Lưu văn bản KHCN thành công.', data: created });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: docBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const currentDoc = await docRepo.findByIdOrFail(req.params.id, { lean: true });
    assertValidOfficialDocumentLifecycle(currentDoc, rest);
    const normalizedStatus = resolveOfficialDocumentStatus(rest);
    const updated = await docRepo.updateById(
      req.params.id,
      { ...rest, status: normalizedStatus, code: rest.code.toUpperCase() },
      { actorId: req.user.sub, expectedUpdatedAt }
    );

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M10',
      targetId: updated._id,
      targetCode: updated.documentNumber,
      summary: `Cập nhật văn bản "${updated.documentNumber}"`,
      changes: { before: updated.__beforeSnapshot },
    });

    sendSuccess(res, { message: 'Cập nhật văn bản thành công.', data: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await docRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M10',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: false,
    });
    const deleted = await docRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M10',
      targetId: deleted._id,
      targetCode: deleted.documentNumber,
      summary: `Xóa mềm văn bản "${deleted.documentNumber}"`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa văn bản.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await docRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await docRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M10',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M10',
      targetId: restored._id,
      targetCode: restored.documentNumber,
      summary: `Khôi phục văn bản "${restored.documentNumber}"`,
    });
    sendSuccess(res, { message: 'Đã khôi phục văn bản.', data: restored });
  })
);

export default router;
