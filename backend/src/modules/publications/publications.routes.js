import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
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
import { Person } from '../people/person.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  AUTHOR_ROLES,
  JOURNAL_CLASSIFICATIONS,
  JournalPublication,
  PROCEEDING_LEVELS,
  ProceedingPublication,
  Publication,
  PUBLICATION_TYPES,
} from './publication.model.js';

const router = Router();
const pubRepo = new BaseRepository(Publication, {
  defaultSearchFields: ['titleNormalized', 'authorsNormalized', 'venueNormalized', 'code', 'doi'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['authors.personId'],
    normalizedNameFields: ['authorsNormalized'],
    rawNameFields: ['authors.fullName'],
  },
});

const EXCEL_COLUMNS = [
  { key: 'publicationType', header: 'Loại công bố* (journal/proceeding)', width: 28 },
  { key: 'code', header: 'Mã bài báo* (VD: TC-CNTT-2026-001)', width: 26 },
  { key: 'title', header: 'Tên bài báo / báo cáo khoa học*', width: 46 },
  { key: 'authorName', header: 'Tác giả chính*', width: 26 },
  { key: 'unitCode', header: 'Mã đơn vị (VD: CNTT)', width: 18 },
  { key: 'venueName', header: 'Tên Tạp chí / Hội thảo*', width: 36 },
  { key: 'issnOrIsbn', header: 'ISSN / ISBN', width: 20 },
  { key: 'publishYear', header: 'Năm xuất bản*', width: 16 },
  { key: 'doi', header: 'DOI (không trùng)', width: 28 },
  { key: 'classification', header: 'Phân loại (scopus_q1/hdcdgs/quoc_te_co_isbn...)', width: 32 },
];

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const prefix = req.query.publicationType === 'proceeding' ? 'KY' : 'TC';
    const code = await suggestNextCodeForModel(Publication, {
      prefix,
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

router.get(
  '/lookup-doi',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const rawInput = String(req.query.doi || '').trim();
    const cleanDoi = rawInput
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
      .replace(/^doi:\s*/i, '')
      .trim()
      .toLowerCase();

    if (!cleanDoi || !cleanDoi.includes('/')) {
      throw new ApiError(400, 'Định dạng mã DOI không hợp lệ (VD: 10.1016/j.future.2024.01.001).');
    }

    const existing = await Publication.findOne({ doi: cleanDoi, deletedAt: null })
      .select('code title')
      .lean();

    let work;
    try {
      const response = await fetch(
        `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`,
        {
          headers: {
            Accept: 'application/json',
            'User-Agent': 'VHB-NCKH-Management/1.0 (mailto:qlkh@vhb.edu.vn)',
          },
          signal: AbortSignal.timeout(7000),
        }
      );

      if (response.status === 404) {
        throw new ApiError(404, `Không tìm thấy công trình nào trên CrossRef với mã DOI "${cleanDoi}".`);
      }
      if (!response.ok) {
        throw new ApiError(502, 'Dịch vụ tra cứu CrossRef quốc tế đang bận. Vui lòng thử lại sau.');
      }

      const body = await response.json();
      work = body?.message;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      throw new ApiError(502, 'Không thể kết nối tới cổng CrossRef DOI quốc tế. Vui lòng kiểm tra mạng.');
    }

    if (!work) {
      throw new ApiError(404, 'Không đọc được dữ liệu metadata từ DOI này.');
    }

    const workType = String(work.type || '').toLowerCase();
    const isProceeding = workType.includes('proceedings') || workType.includes('conference');
    const publicationType = isProceeding ? 'proceeding' : 'journal';

    const title = Array.isArray(work.title) ? work.title[0] || '' : String(work.title || '');
    const containerTitle = Array.isArray(work['container-title'])
      ? work['container-title'][0] || ''
      : String(work['container-title'] || '');

    const dateParts =
      work.published?.['date-parts']?.[0] ||
      work['published-print']?.['date-parts']?.[0] ||
      work['published-online']?.['date-parts']?.[0] ||
      work.issued?.['date-parts']?.[0] ||
      [];

    const publishYear = Number(dateParts[0]) || new Date().getFullYear();
    const month = dateParts[1] ? String(dateParts[1]).padStart(2, '0') : '01';
    const day = dateParts[2] ? String(dateParts[2]).padStart(2, '0') : '01';
    const publishedDate = dateParts[0] ? `${publishYear}-${month}-${day}` : '';

    // Tự động đối sánh tên tác giả với hồ sơ nhân sự nội bộ VHB (M03)
    const internalPeople = await Person.find({ deletedAt: null })
      .populate('unitId', 'name')
      .select('_id code fullName fullNameNormalized academicDegree unitId email')
      .lean();
    const peopleByNorm = new Map(
      internalPeople.map((p) => [p.fullNameNormalized || normalizeVietnamese(p.fullName), p])
    );

    const rawAuthors = Array.isArray(work.author) ? work.author : [];
    const authors = rawAuthors.slice(0, 20).map((a, idx) => {
      const fullName = [a.family, a.given].filter(Boolean).join(' ').trim() || a.name || 'Tác giả';
      const reverseName = [a.given, a.family].filter(Boolean).join(' ').trim();
      const matched =
        peopleByNorm.get(normalizeVietnamese(fullName)) ||
        peopleByNorm.get(normalizeVietnamese(reverseName));

      const affil = Array.isArray(a.affiliation) && a.affiliation[0]?.name ? a.affiliation[0].name : '';

      return {
        personId: matched?._id || null,
        code: matched?.code || '',
        fullName: matched?.fullName || reverseName || fullName,
        academicDegree: matched?.academicDegree || '',
        unitName: matched?.unitId?.name || affil || '',
        email: matched?.email || '',
        roles: [idx === 0 ? 'tac_gia_chinh' : 'dong_tac_gia'],
      };
    });

    sendSuccess(res, {
      message: existing
        ? `Đã tải metadata từ CrossRef (Lưu ý: DOI này đã tồn tại trên hồ sơ ${existing.code}).`
        : 'Đã tự động điền thông tin bài báo từ CrossRef DOI thành công.',
      data: {
        duplicateRecord: existing || null,
        doi: cleanDoi,
        publicationType,
        title: title.replace(/\s+/g, ' ').trim(),
        publishYear,
        publishedDate,
        journalName: !isProceeding ? containerTitle : '',
        issn: Array.isArray(work.ISSN) ? work.ISSN[0] || '' : '',
        conferenceName: isProceeding ? containerTitle : '',
        isbn: Array.isArray(work.ISBN) ? work.ISBN[0] || '' : '',
        volume: work.volume || '',
        issue: work.issue || '',
        pages: work.page || '',
        publisher: work.publisher || '',
        url: work.URL || `https://doi.org/${cleanDoi}`,
        authors,
      },
    });
  })
);

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'CongBoKhoaHoc_M06',
      columns: EXCEL_COLUMNS,
      rows: [
        {
          publicationType: 'journal',
          code: 'TC-CNTT-2026-010',
          title: 'Deep Learning Approaches for Vietnamese Academic Document Classification',
          authorName: 'TS. Nguyễn Văn An',
          unitCode: 'CNTT',
          venueName: 'IEEE Access',
          issnOrIsbn: '2169-3536',
          publishYear: '2026',
          doi: '10.1109/access.2026.998877',
          classification: 'scopus_q1',
        },
      ],
      instruction:
        '1. Loại công bố nhận: journal (Tạp chí) hoặc proceeding (Kỷ yếu hội thảo).\n2. Mã bài báo và DOI không được trùng với dữ liệu đã có.',
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Cong_Bo_Khoa_Hoc_VHB.xlsx"');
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
      Publication.find({}).select('code doi').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const existingDois = new Set(existingDocs.map((d) => d.doi?.toLowerCase()).filter(Boolean));
    const seenCodes = new Set();
    const seenDois = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const publicationType = raw.publicationType?.toLowerCase();
        const code = raw.code?.toUpperCase();
        const title = raw.title?.trim();
        const authorName = raw.authorName?.trim();
        const venueName = raw.venueName?.trim();
        const publishYear = Number(raw.publishYear);
        const doi = raw.doi?.trim().toLowerCase() || '';

        if (!PUBLICATION_TYPES.includes(publicationType)) {
          reasons.push('Loại công bố phải là journal hoặc proceeding');
        }
        if (!code) reasons.push('Thiếu mã công bố');
        else if (existingCodes.has(code) || seenCodes.has(code)) reasons.push(`Mã "${code}" bị trùng`);

        if (doi && (existingDois.has(doi) || seenDois.has(doi))) {
          reasons.push(`DOI "${doi}" đã tồn tại trong hệ thống`);
        }

        if (!title) reasons.push('Thiếu tên bài báo');
        if (!authorName) reasons.push('Thiếu tác giả chính');
        if (!venueName) reasons.push('Thiếu tên Tạp chí / Hội thảo');
        if (Number.isNaN(publishYear) || publishYear < 1990 || publishYear > 2100) {
          reasons.push('Năm xuất bản không hợp lệ');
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

        if (reasons.length > 0) return { ok: false, reasons };

        seenCodes.add(code);
        if (doi) seenDois.add(doi);

        return {
          ok: true,
          data: {
            publicationType,
            code,
            title,
            publishYear,
            unitId,
            unitName,
            doi,
            venueName,
            issnOrIsbn: raw.issnOrIsbn || '',
            classification: raw.classification?.toLowerCase() || '',
            authors: [
              {
                fullName: authorName,
                unitName,
                roles: ['tac_gia_chinh', 'tac_gia_lien_he'],
              },
            ],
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

    let count = 0;
    for (const r of rows) {
      const common = {
        code: String(r.code).toUpperCase(),
        title: r.title,
        publishYear: Number(r.publishYear),
        unitId: r.unitId || null,
        doi: r.doi || '',
        authors: r.authors || [],
        createdBy: req.user.sub,
        updatedBy: req.user.sub,
      };

      if (r.publicationType === 'proceeding') {
        await ProceedingPublication.create({
          ...common,
          conferenceName: r.venueName,
          isbn: r.issnOrIsbn || '',
          proceedingLevel: PROCEEDING_LEVELS.includes(r.classification) ? r.classification : 'quoc_gia_co_isbn',
          hasIsbn: Boolean(r.issnOrIsbn),
        });
      } else {
        await JournalPublication.create({
          ...common,
          journalName: r.venueName,
          issn: r.issnOrIsbn || '',
          journalClassifications: JOURNAL_CLASSIFICATIONS.includes(r.classification) ? [r.classification] : [],
        });
      }
      count += 1;
    }

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M06',
      summary: `Nhập thành công ${count} công bố khoa học từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${count} công bố khoa học.`,
      data: { importedCount: count },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, publicationType, publishYear, unitId, contributorGroup, viewScope } = req.query;
    const filters = {};
    if (publicationType) filters.publicationType = publicationType;
    if (publishYear) filters.publishYear = Number(publishYear);
    if (unitId) filters.unitId = unitId;

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['authors'],
      user: req.user,
      unitId,
    });

    const query = pubRepo.buildScopedQuery({
      filters,
      extraClauses,
      keyword,
      user: req.user,
      viewScope,
    });

    const items = await Publication.find(query)
      .populate('unitId', 'code name')
      .sort({ publishYear: -1, createdAt: -1 })
      .limit(5000)
      .lean();

    const buffer = await buildExcelBuffer({
      sheetName: 'CongBoKhoaHoc_VHB',
      reportTitle: 'BÁO CÁO DANH MỤC CÔNG BỐ KHOA HỌC (TẠP CHÍ & KỶ YẾU HỘI THẢO)',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'typeLabel', header: 'Loại', width: 16 },
        { key: 'code', header: 'Mã công bố', width: 20 },
        { key: 'title', header: 'Tên bài báo / công trình', width: 46 },
        { key: 'authors', header: 'Nhóm tác giả', width: 32 },
        { key: 'venue', header: 'Tạp chí / Kỷ yếu Hội thảo', width: 34 },
        { key: 'issnIsbn', header: 'ISSN / ISBN', width: 18 },
        { key: 'publishYear', header: 'Năm', width: 10 },
        { key: 'doi', header: 'DOI', width: 28 },
      ],
      rows: items.map((p, i) => ({
        stt: i + 1,
        typeLabel: p.publicationType === 'proceeding' ? 'Kỷ yếu' : 'Tạp chí',
        code: p.code,
        title: p.title,
        authors: (p.authors || []).map((a) => a.fullName).join(', '),
        venue: p.journalName || p.conferenceName || '',
        issnIsbn: p.issn || p.isbn || '',
        publishYear: p.publishYear,
        doi: p.doi || '',
      })),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_Cong_Bo_Khoa_Hoc_VHB.xlsx"');
    return res.send(buffer);
  })
);

const authorZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ tên tác giả'),
  academicDegree: z.string().optional().default(''),
  unitName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  roles: z.array(z.enum(AUTHOR_ROLES)).min(1, 'Chọn ít nhất 1 vai trò tác giả'),
});

const publicationBodySchema = z
  .object({
    publicationType: z.enum(PUBLICATION_TYPES),
    code: z.string().trim().min(2, 'Vui lòng nhập mã công bố'),
    title: z.string().trim().min(3, 'Vui lòng nhập tên bài báo'),
    authors: z.array(authorZod).min(1, 'Cần ít nhất 1 tác giả'),
    publishYear: z.coerce.number().int().min(1990).max(2100),
    unitId: z.string().nullable().optional(),
    doi: z.string().trim().optional().default(''),
    url: z.string().trim().optional().default(''),
    fundingSource: z.string().trim().optional().default(''),
    journalName: z.string().trim().optional().default(''),
    issn: z.string().trim().optional().default(''),
    volume: z.string().trim().optional().default(''),
    issue: z.string().trim().optional().default(''),
    pages: z.string().trim().optional().default(''),
    acceptedDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    publishedDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    hdcdgsScore: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().min(0).nullable().optional()
    ),
    journalClassifications: z.array(z.enum(JOURNAL_CLASSIFICATIONS)).optional().default([]),
    conferenceName: z.string().trim().optional().default(''),
    isbn: z.string().trim().optional().default(''),
    proceedingLevel: z.enum(PROCEEDING_LEVELS).optional().default('quoc_gia_co_isbn'),
    hasIsbn: z.boolean().optional().default(true),
    publisher: z.string().trim().optional().default(''),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.publicationType === 'journal') {
      if (!data.journalName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['journalName'],
          message: 'Vui lòng nhập tên Tạp chí khoa học',
        });
      }
      if (data.acceptedDate && data.publishedDate && data.acceptedDate > data.publishedDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['acceptedDate'],
          message: 'Ngày chấp nhận đăng không được sau ngày xuất bản (F03).',
        });
      }
    } else if (!data.conferenceName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['conferenceName'],
        message: 'Vui lòng nhập tên Hội thảo / Kỷ yếu',
      });
    }
  });

const ensureUniqueDoi = async (doi, excludeId = null) => {
  if (!doi) return;
  const cleanDoi = doi.trim().toLowerCase();
  const query = { doi: cleanDoi };
  if (excludeId) query._id = { $ne: excludeId };
  const existing = await Publication.findOne(query).select('_id code').lean();
  if (existing) {
    throw new ApiError(409, `Chỉ số DOI "${cleanDoi}" đã tồn tại ở hồ sơ ${existing.code} (F03).`, {
      doi: `DOI này đã tồn tại ở hồ sơ ${existing.code}`,
    });
  }
};

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      publicationType,
      publishYear,
      unitId,
      classification,
      contributorGroup,
      viewScope,
      includeDeleted,
    } = req.query;
    const filters = {};
    if (publicationType) filters.publicationType = publicationType;
    if (publishYear) filters.publishYear = Number(publishYear);
    if (unitId) filters.unitId = unitId;
    if (classification) filters.journalClassifications = classification;

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['authors'],
      user: req.user,
      unitId,
    });

    const result = await pubRepo.paginate({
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
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: publicationBodySchema }),
  asyncHandler(async (req, res) => {
    const cleanDoi = req.body.doi ? req.body.doi.trim().toLowerCase() : '';
    await ensureUniqueDoi(cleanDoi);

    const Model = req.body.publicationType === 'proceeding' ? ProceedingPublication : JournalPublication;
    const created = await Model.create({
      ...req.body,
      code: req.body.code.toUpperCase(),
      doi: cleanDoi,
      unitId: req.body.unitId || null,
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    });

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M06',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm công bố khoa học "${created.title}" (${created.code})`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Lưu công bố khoa học thành công.', data: created });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: publicationBodySchema }),
  asyncHandler(async (req, res) => {
    const existing = await pubRepo.findByIdOrFail(req.params.id);

    if (
      req.body.expectedUpdatedAt &&
      existing.updatedAt &&
      new Date(req.body.expectedUpdatedAt).getTime() !== new Date(existing.updatedAt).getTime()
    ) {
      throw new ApiError(409, 'Hồ sơ vừa được người khác cập nhật. Vui lòng tải lại trước khi lưu.');
    }

    const cleanDoi = req.body.doi ? req.body.doi.trim().toLowerCase() : '';
    await ensureUniqueDoi(cleanDoi, existing._id);

    const { expectedUpdatedAt, ...rest } = req.body;
    const payload = {
      ...rest,
      code: rest.code.toUpperCase(),
      doi: cleanDoi,
      unitId: rest.unitId || null,
      titleNormalized: normalizeVietnamese(rest.title),
      authorsNormalized: (rest.authors || []).map((a) => normalizeVietnamese(a.fullName)).join(' '),
      venueNormalized: normalizeVietnamese(rest.journalName || rest.conferenceName || ''),
      updatedBy: req.user.sub,
    };

    const beforeSnap = existing.toObject ? existing.toObject() : { ...existing };
    await Publication.collection.updateOne(
      { _id: existing._id },
      { $set: { ...payload, updatedAt: new Date() } }
    );
    const updated = await Publication.findById(existing._id).populate('unitId', 'code name');

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M06',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật công bố khoa học "${updated.title}" (${updated.code})`,
      changes: { before: beforeSnap },
    });

    sendSuccess(res, { message: 'Cập nhật công bố khoa học thành công.', data: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await pubRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeGenericRecordSoftDelete({
      refModule: 'M06',
      recordDoc: existing,
      actorId: req.user.sub,
      checkConversionLock: true,
    });
    const deleted = await pubRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M06',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm công bố khoa học "${deleted.title}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa công bố khoa học.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await pubRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await pubRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M06',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M06',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục công bố khoa học "${restored.title}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục công bố khoa học.', data: restored });
  })
);

export default router;

