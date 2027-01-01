import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import {
  invalidateAuthUserCache,
  requireAuth,
  requirePermission,
  requireRole,
} from '../../shared/middlewares/auth.middleware.js';
import {
  countAllPersonReferences,
  syncLinkedUsersWithPersonState,
} from '../../shared/services/relationalIntegrity.service.js';
import { uploadExcelMemory } from '../../shared/middlewares/excelUpload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { suggestNextCodeForModel } from '../../shared/utils/codeGenerator.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { maskListForUser, maskRecordForUser } from '../../shared/utils/scopeFilter.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { Unit } from '../catalogs/unit.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  notifyAccountProvisioned,
  notifyAdminPasswordReset,
} from '../system/emailWorkflowNotifications.js';
import { User } from '../system/user.model.js';
import { Project } from '../projects/project.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { Publication } from '../publications/publication.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Event } from '../ip-events/event.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { ConversionResult } from '../conversions/conversionResult.model.js';
import { Person, PERSON_TYPES } from './person.model.js';

const router = Router();
const personRepo = new BaseRepository(Person, {
  defaultSearchFields: [
    'fullNameNormalized',
    'code',
    'email',
    'orcid',
    'major',
    'studentClass',
    'cohort',
  ],
  scopeConfig: {
    selfPersonCollection: true,
  },
});

const PERSON_TYPE_PREFIX = {
  lecturer: 'GV',
  expert: 'CG',
  student: 'SV',
};

const PERSON_TYPE_LABELS = {
  lecturer: 'Giảng viên',
  expert: 'Chuyên gia',
  student: 'Sinh viên',
};

const PEOPLE_EXCEL_COLUMNS = [
  { key: 'personType', header: 'Loại hồ sơ* (lecturer/expert/student)', width: 32 },
  { key: 'code', header: 'Mã số* (VD: GV-2026-001)', width: 22 },
  { key: 'fullName', header: 'Họ và tên*', width: 28 },
  { key: 'unitCode', header: 'Mã đơn vị (VD: CNTT)', width: 20 },
  { key: 'academicDegree', header: 'Học vị (VD: Tiến sĩ)', width: 22 },
  { key: 'email', header: 'Email', width: 28 },
  { key: 'phone', header: 'Điện thoại', width: 16 },
  { key: 'studentClass', header: 'Lớp (Sinh viên)', width: 18 },
  { key: 'cohort', header: 'Khóa (Sinh viên)', width: 16 },
  { key: 'isInternal', header: 'Trong trường (true/false)', width: 22 },
  { key: 'externalOrganization', header: 'Cơ quan ngoài trường', width: 28 },
  { key: 'orcid', header: 'ORCID (Chuyên gia)', width: 22 },
  { key: 'scopusId', header: 'Scopus ID', width: 18 },
  { key: 'hIndex', header: 'h-index', width: 12 },
];

// Gợi ý mã tự động theo loại nhân sự (GV / CG / SV)
router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const personType = PERSON_TYPES.includes(req.query.personType) ? req.query.personType : 'lecturer';
    const prefix = PERSON_TYPE_PREFIX[personType];
    const code = await suggestNextCodeForModel(Person, {
      prefix,
      unitCode: req.query.unitCode || '',
      year: new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

// Autocomplete nhanh phục vụ chọn Thành viên / Hội đồng (PersonSnapshot) cho Đợt 2–4
router.get(
  '/autocomplete',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const { q = '', personType, limit = 15 } = req.query;
    const query = { deletedAt: null, isActive: true };
    if (personType && PERSON_TYPES.includes(personType)) {
      query.personType = personType;
    } else if (req.user?.role === ROLES.FACULTY_LEADER) {
      query.personType = { $in: ['lecturer', 'student'] };
    }
    if (
      [ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT].includes(req.user?.role) &&
      req.user?.unitId
    ) {
      query.unitId = req.user.unitId;
    }

    if (q && String(q).trim()) {
      const norm = normalizeVietnamese(q);
      const rawEsc = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const normEsc = norm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { fullNameNormalized: { $regex: normEsc, $options: 'i' } },
        { code: { $regex: rawEsc, $options: 'i' } },
        { email: { $regex: rawEsc, $options: 'i' } },
      ];
    }

    const docs = await Person.find(query)
      .populate('unitId', 'code name')
      .sort({ fullName: 1 })
      .limit(Math.min(30, Number(limit) || 15))
      .lean();

    const snapshots = docs.map((p) => ({
      personId: p._id,
      personType: p.personType,
      code: p.code,
      fullName: p.fullName,
      academicDegree: p.academicDegree || '',
      unitName: p.unitId?.name || p.externalOrganization || '',
      email: p.email || '',
      phone: p.phone || '',
      studentClass: p.studentClass || '',
      cohort: p.cohort || '',
      major: p.major || '',
    }));

    sendSuccess(res, { data: snapshots });
  })
);

// ================= UC09 & UC10: NHẬP / XUẤT EXCEL =================

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const sampleRows = [
      {
        personType: 'lecturer',
        code: 'GV-CNTT-2026-010',
        fullName: 'Nguyễn Minh Hoàng',
        unitCode: 'CNTT',
        academicDegree: 'Tiến sĩ',
        email: 'hoang.nm@vhb.edu.vn',
        phone: '0912345678',
        studentClass: '',
        cohort: '',
        isInternal: 'true',
        externalOrganization: '',
        orcid: '0000-0002-1825-0097',
        scopusId: '',
        hIndex: '6',
      },
      {
        personType: 'student',
        code: 'SV-CNTT-2026-025',
        fullName: 'Trần Thu Hà',
        unitCode: 'CNTT',
        academicDegree: '',
        email: 'ha.tt@sv.vhb.edu.vn',
        phone: '0987654321',
        studentClass: 'K18-CNTT1',
        cohort: 'K18',
        isInternal: 'true',
        externalOrganization: '',
        orcid: '',
        scopusId: '',
        hIndex: '',
      },
    ];

    const buffer = await buildExcelBuffer({
      sheetName: 'HoSoNhanSu_M03',
      columns: PEOPLE_EXCEL_COLUMNS,
      rows: sampleRows,
      instruction:
        '1. Giữ nguyên dòng tiêu đề ở hàng 1.\n2. Cột Loại hồ sơ nhận 1 trong 3 giá trị: lecturer (Giảng viên), expert (Chuyên gia), student (Sinh viên).\n3. Mã số không được trùng với hồ sơ đã có trong hệ thống.',
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_Ho_So_Nhan_Su_VHB.xlsx"');
    return res.send(buffer);
  })
);

router.post(
  '/excel/preview',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  uploadExcelMemory.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, 'Vui lòng chọn tệp Excel (.xlsx) để kiểm tra.');
    }

    const [units, existingPeople] = await Promise.all([
      Unit.find({ deletedAt: null }).select('_id code name').lean(),
      Person.find({}).select('code').lean(),
    ]);

    const unitByCode = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingPeople.map((p) => p.code.toUpperCase()));
    const seenInFile = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: PEOPLE_EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const personType = raw.personType?.toLowerCase();
        const code = raw.code?.toUpperCase();
        const fullName = raw.fullName?.trim();

        if (!PERSON_TYPES.includes(personType)) {
          reasons.push('Loại hồ sơ phải là lecturer, expert hoặc student');
        }
        if (!code || code.length < 2) {
          reasons.push('Thiếu mã số hồ sơ');
        } else if (existingCodes.has(code)) {
          reasons.push(`Mã "${code}" đã tồn tại trong hệ thống`);
        } else if (seenInFile.has(code)) {
          reasons.push(`Mã "${code}" bị lặp lại trong tệp Excel`);
        }

        if (!fullName || fullName.length < 2) {
          reasons.push('Thiếu họ và tên');
        }

        if (raw.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.email)) {
          reasons.push('Định dạng email không hợp lệ');
        }

        let unitId = null;
        let unitName = '';
        if (raw.unitCode) {
          const foundUnit = unitByCode.get(raw.unitCode.toUpperCase());
          if (!foundUnit) {
            reasons.push(`Mã đơn vị "${raw.unitCode}" không tồn tại trong danh mục đơn vị`);
          } else {
            unitId = foundUnit._id;
            unitName = foundUnit.name;
          }
        }

        let hIndex = null;
        if (raw.hIndex !== '') {
          const parsedH = Number(raw.hIndex);
          if (Number.isNaN(parsedH) || parsedH < 0) {
            reasons.push('Chỉ số h-index phải là số không âm');
          } else {
            hIndex = parsedH;
          }
        }

        if (reasons.length > 0) {
          return { ok: false, reasons };
        }

        seenInFile.add(code);
        return {
          ok: true,
          data: {
            personType,
            code,
            fullName,
            unitId,
            unitName,
            academicDegree: raw.academicDegree || '',
            email: raw.email?.toLowerCase() || '',
            phone: raw.phone || '',
            studentClass: raw.studentClass || '',
            cohort: raw.cohort || '',
            isInternal: raw.isInternal?.toLowerCase() !== 'false',
            externalOrganization: raw.externalOrganization || '',
            orcid: raw.orcid || '',
            scopusId: raw.scopusId || '',
            hIndex,
          },
        };
      },
    });

    sendSuccess(res, {
      message: `Đã kiểm tra ${preview.summary.totalRows} dòng dữ liệu.`,
      data: preview,
    });
  })
);

const confirmImportSchema = z.object({
  rows: z.array(
    z.object({
      personType: z.enum(PERSON_TYPES),
      code: z.string().trim().min(2),
      fullName: z.string().trim().min(2),
      unitId: z.string().nullable().optional(),
      academicDegree: z.string().optional().default(''),
      email: z.string().optional().default(''),
      phone: z.string().optional().default(''),
      studentClass: z.string().optional().default(''),
      cohort: z.string().optional().default(''),
      isInternal: z.boolean().optional().default(true),
      externalOrganization: z.string().optional().default(''),
      orcid: z.string().optional().default(''),
      scopusId: z.string().optional().default(''),
      hIndex: z.number().nullable().optional(),
    })
  ).min(1, 'Không có dòng hợp lệ nào để nhập.'),
});

router.post(
  '/excel/import',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: confirmImportSchema }),
  asyncHandler(async (req, res) => {
    const docsToCreate = req.body.rows.map((r) => ({
      ...r,
      code: r.code.toUpperCase(),
      fullNameNormalized: normalizeVietnamese(r.fullName),
      unitId: r.unitId || null,
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    }));

    const inserted = await Person.insertMany(docsToCreate, { ordered: false });

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M03',
      summary: `Nhập thành công ${inserted.length} hồ sơ nhân sự từ tệp Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${inserted.length} hồ sơ nhân sự.`,
      data: { importedCount: inserted.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, personType, unitId, isActive } = req.query;
    const filters = {};
    if (req.user?.role === ROLES.FACULTY_LEADER) {
      filters.personType =
        personType && ['lecturer', 'student'].includes(personType)
          ? personType
          : { $in: ['lecturer', 'student'] };
    } else if (personType) {
      filters.personType = personType;
    }
    if (unitId) filters.unitId = unitId;
    if (isActive === 'true') filters.isActive = true;
    if (isActive === 'false') filters.isActive = false;

    const query = personRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
    });

    const rawItems = await Person.find(query)
      .populate('unitId', 'code name')
      .sort({ personType: 1, code: 1 })
      .limit(5000)
      .lean();
    const items = maskListForUser(rawItems, req.user);

    const exportColumns = [
      { key: 'stt', header: 'STT', width: 8 },
      { key: 'personTypeLabel', header: 'Phân loại', width: 16 },
      { key: 'code', header: 'Mã số', width: 20 },
      { key: 'fullName', header: 'Họ và tên', width: 28 },
      { key: 'academicDegree', header: 'Học vị', width: 20 },
      { key: 'unitName', header: 'Đơn vị / Cơ quan', width: 32 },
      { key: 'email', header: 'Email', width: 28 },
      { key: 'phone', header: 'Điện thoại', width: 16 },
      { key: 'orcid', header: 'ORCID', width: 22 },
      { key: 'hIndex', header: 'h-index', width: 10 },
      { key: 'major', header: 'Ngành học / Chuyên môn', width: 30 },
      { key: 'studentInfo', header: 'Lớp / Khóa', width: 22 },
    ];

    const rows = items.map((p, idx) => ({
      stt: idx + 1,
      personTypeLabel: PERSON_TYPE_LABELS[p.personType] || p.personType,
      code: p.code,
      fullName: p.fullName,
      academicDegree: p.academicDegree || '',
      unitName: p.unitId?.name || p.externalOrganization || '',
      email: p.email || '',
      phone: p.phone || '',
      orcid: p.orcid || '',
      hIndex: p.hIndex ?? '',
      major: p.major || '',
      studentInfo: [p.studentClass, p.cohort].filter(Boolean).join(' · '),
    }));

    const buffer = await buildExcelBuffer({
      sheetName: 'DanhSachNhanSu_VHB',
      reportTitle: 'BÁO CÁO DANH SÁCH GIẢNG VIÊN, CHUYÊN GIA VÀ SINH VIÊN NGHIÊN CỨU KHOA HỌC',
      reporterName: req.user?.fullName || '',
      columns: exportColumns,
      rows,
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_Nhan_Su_NCKH_VHB.xlsx"');
    return res.send(buffer);
  })
);

// ================= CRUD HỒ SƠ NHÂN SỰ & CHUYÊN GIA (FORM F07) =================

router.get(
  '/',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER),
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      personType,
      unitId,
      major,
      cohort,
      isActive,
      includeDeleted,
    } = req.query;
    const filters = {};
    if (req.user?.role === ROLES.FACULTY_LEADER) {
      filters.personType =
        personType && ['lecturer', 'student'].includes(personType)
          ? personType
          : { $in: ['lecturer', 'student'] };
    } else if (personType) {
      filters.personType = personType;
    }
    if (unitId) filters.unitId = unitId;
    if (major) filters.major = major;
    if (cohort) filters.cohort = { $regex: cohort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (isActive === 'true') filters.isActive = true;
    if (isActive === 'false') filters.isActive = false;

    const result = await personRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { updatedAt: -1 },
      sortBy: req.query.sortBy,
      user: req.user,
    });

    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

router.get(
  '/:id/dossier',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const person = await personRepo.findByIdOrFail(req.params.id, {
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
    });

    // Kiểm tra quyền phạm vi truy cập hồ sơ lý lịch khoa học
    if (req.user.role === ROLES.FACULTY_LEADER) {
      if (String(person.unitId?._id || person.unitId || '') !== String(req.user.unitId || '')) {
        throw new ApiError(403, 'Bạn chỉ được xem lý lịch khoa học của nhân sự thuộc đơn vị mình.');
      }
    } else if (req.user.role === ROLES.LECTURER || req.user.role === ROLES.STUDENT) {
      const sameId = req.user.personId && String(person._id) === String(req.user.personId);
      const sameName =
        normalizeVietnamese(person.fullName) === normalizeVietnamese(req.user.fullName || '');
      if (!sameId && !sameName) {
        throw new ApiError(403, 'Bạn chỉ được xem phiếu lý lịch khoa học của chính mình.');
      }
    }

    const normName = (person.fullNameNormalized || normalizeVietnamese(person.fullName)).replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    );

    const [
      projects,
      studentProjects,
      publications,
      teachingMaterials,
      ipAssets,
      researchGroups,
      conversions,
      quotaCatalogs,
    ] = await Promise.all([
      Project.find({
        deletedAt: null,
        $or: [
          { 'members.personId': person._id },
          { leaderNameNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ academicYear: -1, createdAt: -1 })
        .lean(),
      StudentProject.find({
        deletedAt: null,
        $or: [
          { 'supervisors.personId': person._id },
          { 'members.personId': person._id },
          { leaderNameNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ academicYear: -1, createdAt: -1 })
        .lean(),
      Publication.find({
        deletedAt: null,
        $or: [
          { 'authors.personId': person._id },
          { authorsNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ publishYear: -1, createdAt: -1 })
        .lean(),
      TeachingMaterial.find({
        deletedAt: null,
        $or: [
          { 'members.personId': person._id },
          { editorNameNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ publishYear: -1, createdAt: -1 })
        .lean(),
      IpAsset.find({
        deletedAt: null,
        $or: [
          { 'authors.personId': person._id },
          { authorsNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ publishYear: -1, createdAt: -1 })
        .lean(),
      ResearchGroup.find({
        deletedAt: null,
        $or: [
          { 'members.personId': person._id },
          { leaderNameNormalized: { $regex: normName, $options: 'i' } },
        ],
      })
        .sort({ establishedYear: -1 })
        .lean(),
      ConversionResult.find({
        deletedAt: null,
        isLatestBatch: true,
        $or: [
          { personId: person._id },
          { personNameNormalized: person.fullNameNormalized || normalizeVietnamese(person.fullName) },
        ],
      })
        .sort({ academicYear: -1, convertedHours: -1 })
        .lean(),
      Catalog.find({ type: 'dinh_muc_gio', deletedAt: null, isActive: true }).lean(),
    ]);

    const degNorm = normalizeVietnamese(person.academicDegree || '');
    let quotaHours = 120;
    for (const q of quotaCatalogs) {
      const qNorm = q.nameNormalized || normalizeVietnamese(q.name);
      if (qNorm && (degNorm === qNorm || degNorm.includes(qNorm))) {
        quotaHours = typeof q.numericValue === 'number' ? q.numericValue : 120;
        break;
      }
    }
    if (person.personType === 'student') quotaHours = 0;

    const totalHours =
      Math.round(conversions.reduce((s, c) => s + (c.convertedHours || 0), 0) * 100) / 100;
    const totalPoints =
      Math.round(conversions.reduce((s, c) => s + (c.convertedPoints || 0), 0) * 100) / 100;
    const diffHours = Math.round((totalHours - quotaHours) * 100) / 100;

    sendSuccess(res, {
      data: {
        person: maskRecordForUser(person, req.user),
        projects: maskListForUser(projects, req.user),
        studentProjects: maskListForUser(studentProjects, req.user),
        publications,
        teachingMaterials: maskListForUser(teachingMaterials, req.user),
        ipAssets,
        researchGroups,
        conversions,
        quotaSummary: {
          quotaHours,
          totalHours,
          totalPoints,
          diffHours,
          completionPct: quotaHours > 0 ? Math.round((totalHours / quotaHours) * 100) : 100,
        },
      },
    });
  })
);

router.get(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const doc = await personRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
      user: req.user,
    });
    sendSuccess(res, { data: doc });
  })
);

const personBodySchema = z.object({
  personType: z.enum(PERSON_TYPES),
  code: z.string().trim().min(2, 'Vui lòng nhập mã số hồ sơ').max(40),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên'),
  gender: z.enum(['nam', 'nu', 'khac', '']).optional().default(''),
  dateOfBirth: z.string().nullable().optional(),
  email: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Định dạng email không hợp lệ'),
  phone: z.string().trim().optional().default(''),
  unitId: z.string().nullable().optional(),
  academicDegree: z.string().trim().optional().default(''),
  major: z.string().trim().optional().default(''),
  studentClass: z.string().trim().optional().default(''),
  cohort: z.string().trim().optional().default(''),
  isInternal: z.boolean().optional().default(true),
  externalOrganization: z.string().trim().optional().default(''),
  orcid: z.string().trim().optional().default(''),
  scopusId: z.string().trim().optional().default(''),
  wosId: z.string().trim().optional().default(''),
  googleScholarUrl: z.string().trim().optional().default(''),
  hIndex: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0, 'h-index phải >= 0').nullable().optional()
  ),
  contractInfo: z.string().trim().optional().default(''),
  conflictOfInterestNote: z.string().trim().optional().default(''),
  isActive: z.boolean().optional().default(true),
  expectedUpdatedAt: z.string().optional(),
});

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: personBodySchema }),
  asyncHandler(async (req, res) => {
    const payload = {
      ...req.body,
      code: req.body.code.toUpperCase(),
      unitId: req.body.unitId || null,
    };

    const created = await personRepo.create(payload, req.user.sub);

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M03',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm hồ sơ ${PERSON_TYPE_LABELS[created.personType]} "${created.fullName}" (${created.code})`,
    });

    sendSuccess(res, { statusCode: 201, message: 'Lưu hồ sơ nhân sự thành công.', data: created });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: personBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    if (rest.code) rest.code = rest.code.toUpperCase();
    if (rest.unitId === '') rest.unitId = null;

    const updated = await personRepo.updateById(req.params.id, rest, {
      actorId: req.user.sub,
      expectedUpdatedAt,
    });
    await syncLinkedUsersWithPersonState(updated);

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M03',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật hồ sơ nhân sự "${updated.fullName}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot, after: rest },
    });

    sendSuccess(res, { message: 'Cập nhật hồ sơ thành công.', data: updated });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const person = await personRepo.findByIdOrFail(req.params.id);

    // Quy tắc UC07: Không xóa hồ sơ người đang được tham chiếu trong đề tài/công bố/hội đồng/giải ngân -> chuyển sang ngừng sử dụng & khóa User liên kết
    const totalRefs = await countAllPersonReferences(person._id);

    if (totalRefs > 0) {
      person.isActive = false;
      person.updatedBy = req.user.sub;
      await person.save();
      await syncLinkedUsersWithPersonState(person, { isActiveOverride: false });

      await recordAudit(req, {
        action: 'DEACTIVATE_REFERENCED',
        module: 'M03',
        targetId: person._id,
        targetCode: person.code,
        summary: `Chuyển nhân sự "${person.fullName}" sang Ngừng sử dụng do đang tham gia ${totalRefs} hồ sơ KHCN`,
      });

      return sendSuccess(res, {
        message: `Hồ sơ "${person.fullName}" đang được tham chiếu trong ${totalRefs} hồ sơ KHCN nên hệ thống tự động chuyển sang trạng thái "Ngừng sử dụng" và khóa đăng nhập liên kết.`,
        data: { deactivatedInstead: true, item: person },
      });
    }

    const deleted = await personRepo.softDelete(req.params.id, req.user.sub);
    await syncLinkedUsersWithPersonState(deleted, { isActiveOverride: false });

    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M03',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm hồ sơ nhân sự "${deleted.fullName}" (${deleted.code})`,
    });

    return sendSuccess(res, { message: 'Đã đánh dấu xóa hồ sơ nhân sự.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const restored = await personRepo.restore(req.params.id, req.user.sub);
    await syncLinkedUsersWithPersonState(restored);

    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M03',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục hồ sơ nhân sự "${restored.fullName}" (${restored.code})`,
    });

    sendSuccess(res, { message: 'Đã khôi phục hồ sơ nhân sự.', data: restored });
  })
);

// ================= HỖ TRỢ ADMIN & CHUYÊN VIÊN ĐẶT LẠI / CẤP MẬT KHẨU CHO SINH VIÊN & NHÂN SỰ =================

async function findLinkedAccountForPerson(person) {
  if (!person?._id) return null;
  const safeUsername = String(person.code || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-');
  const safeEmail = String(person.email || '').trim().toLowerCase();

  const clauses = [{ personId: person._id }];
  if (safeUsername) clauses.push({ username: safeUsername });
  if (safeEmail) clauses.push({ email: safeEmail });

  return User.findOne({ $or: clauses });
}

router.get(
  '/:id/account-status',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF),
  asyncHandler(async (req, res) => {
    const person = await personRepo.findByIdOrFail(req.params.id, {
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
    });

    const linkedUser = await findLinkedAccountForPerson(person);
    const activeLinked = linkedUser && !linkedUser.deletedAt ? linkedUser : null;
    const isProtectedAdminAccount =
      Boolean(activeLinked && activeLinked.role === ROLES.ADMIN) &&
      req.user.role !== ROLES.ADMIN;

    return sendSuccess(res, {
      data: {
        person: {
          _id: person._id,
          code: person.code,
          fullName: person.fullName,
          personType: person.personType,
          email: person.email || '',
          unitName: person.unitId?.name || person.externalOrganization || '',
          studentClass: person.studentClass || '',
          cohort: person.cohort || '',
        },
        account: activeLinked
          ? {
              _id: activeLinked._id,
              username: activeLinked.username,
              email: activeLinked.email || '',
              role: activeLinked.role,
              isActive: Boolean(activeLinked.isActive),
              isLocked: Boolean(
                activeLinked.lockedUntil && new Date(activeLinked.lockedUntil) > new Date()
              ),
              lastLoginAt: activeLinked.lastLoginAt || null,
            }
          : null,
        canManagePassword: !isProtectedAdminAccount,
      },
    });
  })
);

const staffResetPersonPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(6, 'Mật khẩu mới tối thiểu 6 ký tự')
    .max(100, 'Mật khẩu tối đa 100 ký tự'),
});

router.post(
  '/:id/reset-account-password',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF),
  validate({ body: staffResetPersonPasswordSchema }),
  asyncHandler(async (req, res) => {
    const person = await personRepo.findByIdOrFail(req.params.id, {
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
    });

    if (person.deletedAt) {
      throw new ApiError(
        400,
        'Hồ sơ nhân sự này đang bị xóa mềm. Vui lòng khôi phục hồ sơ trước khi cấp hoặc đặt lại mật khẩu.'
      );
    }

    const linkedUser = await findLinkedAccountForPerson(person);

    // Chặn leo thang đặc quyền: Chuyên viên (staff) tuyệt đối không được phép đổi mật khẩu của Quản trị viên (admin)
    if (linkedUser && linkedUser.role === ROLES.ADMIN && req.user.role !== ROLES.ADMIN) {
      throw new ApiError(
        403,
        'Chuyên viên chỉ được phép hỗ trợ đặt lại mật khẩu cho Sinh viên, Giảng viên và Nhân sự các Khoa — không được thay đổi tài khoản Quản trị viên.'
      );
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    const personLabel = PERSON_TYPE_LABELS[person.personType] || 'Nhân sự';

    if (linkedUser) {
      linkedUser.passwordHash = passwordHash;
      linkedUser.personId = linkedUser.personId || person._id;
      linkedUser.unitId = linkedUser.unitId || person.unitId?._id || person.unitId || null;
      linkedUser.isActive = true;
      linkedUser.deletedAt = null;
      linkedUser.deletedBy = null;
      linkedUser.failedLoginAttempts = 0;
      linkedUser.lockedUntil = null;
      linkedUser.passwordResetOtpHash = '';
      linkedUser.passwordResetExpiresAt = null;
      linkedUser.passwordResetAttempts = 0;
      linkedUser.sessionVersion = (linkedUser.sessionVersion || 1) + 1;
      linkedUser.updatedBy = req.user.sub;
      await linkedUser.save();
      invalidateAuthUserCache(linkedUser._id);

      await recordAudit(req, {
        action: 'RESET_PASSWORD',
        module: 'M03',
        targetId: linkedUser._id,
        targetCode: person.code,
        summary: `${req.user.fullName} đặt lại mật khẩu & mở khóa tài khoản đăng nhập (${linkedUser.username}) cho ${personLabel} ${person.fullName} (${person.code})`,
      });

      notifyAdminPasswordReset({
        email: linkedUser.email || person.email || '',
        fullName: person.fullName,
        username: linkedUser.username,
        personCode: person.code,
        newPassword: req.body.newPassword,
        actorName: req.user.fullName || 'Phòng Quản lý Khoa học & Xuất bản',
      });

      return sendSuccess(res, {
        message: `Đã đặt lại mật khẩu mới cho ${personLabel} "${person.fullName}" (${person.code}). Người dùng có thể đăng nhập ngay bằng Mã số hoặc Email.`,
        data: {
          createdNewAccount: false,
          username: linkedUser.username,
          personCode: person.code,
          email: linkedUser.email || person.email || '',
          role: linkedUser.role,
          fullName: person.fullName,
        },
      });
    }

    // Nếu Sinh viên / Giảng viên chưa có tài khoản User trong M01 -> tự động khởi tạo tài khoản liên kết & gán mật khẩu ngay
    let baseUsername = String(person.code || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '-');
    if (!baseUsername || baseUsername.length < 3) {
      baseUsername = `vhb-${String(person._id).slice(-8)}`;
    }
    if (await User.exists({ username: baseUsername })) {
      baseUsername = `${baseUsername}-${String(person._id).slice(-4)}`;
    }

    const cleanEmail = String(person.email || '').trim().toLowerCase();
    const emailTaken = cleanEmail ? await User.exists({ email: cleanEmail }) : true;
    const assignedRole =
      person.personType === 'student' ? ROLES.STUDENT : ROLES.LECTURER;

    const createdUser = await User.create({
      username: baseUsername,
      passwordHash,
      fullName: person.fullName,
      email: !emailTaken ? cleanEmail : '',
      phone: person.phone || '',
      role: assignedRole,
      unitId: person.unitId?._id || person.unitId || null,
      personId: person._id,
      isActive: true,
      sessionVersion: 1,
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    });

    await recordAudit(req, {
      action: 'RESET_PASSWORD',
      module: 'M03',
      targetId: createdUser._id,
      targetCode: person.code,
      summary: `${req.user.fullName} kích hoạt tài khoản (${createdUser.username}) và cấp mật khẩu mới cho ${personLabel} ${person.fullName} (${person.code})`,
    });

    notifyAccountProvisioned({
      email: createdUser.email || person.email || '',
      fullName: person.fullName,
      username: createdUser.username,
      personCode: person.code,
      roleLabel: personLabel,
      unitName: person.unitId?.name || '',
      temporaryPassword: req.body.newPassword,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: `Đã kích hoạt tài khoản và cấp mật khẩu mới cho ${personLabel} "${person.fullName}" (${person.code}).`,
      data: {
        createdNewAccount: true,
        username: createdUser.username,
        personCode: person.code,
        email: createdUser.email || person.email || '',
        role: createdUser.role,
        fullName: person.fullName,
      },
    });
  })
);

export default router;
