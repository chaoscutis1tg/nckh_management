import { Router } from 'express';
import { z } from 'zod';
import { PAGINATION, PROJECT_STATUSES } from '../../config/constants.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository, resolveSafeSort } from '../../shared/base/base.repository.js';
import {
  assertSettlementLockNotViolated,
  computeCouncilAverageFromMembers,
  detectCouncilMemberConflicts,
  isProjectLockedAfterSettlement,
  PROPOSAL_STAGES,
} from '../../shared/base/subSchemas.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import {
  assertConversionLockedStatusNotRegressed,
  cascadeAfterRecordRestore,
  cascadeBeforeProjectSoftDelete,
  syncLinkedDisbursementsAfterProjectUpdate,
} from '../../shared/services/relationalIntegrity.service.js';
import {
  assertProposalReviewLifecycleAllowed,
  assertValidProjectStatusTransition,
} from '../../shared/services/lifecycle.service.js';
import { uploadExcelMemory } from '../../shared/middlewares/excelUpload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { suggestNextCodeForModel } from '../../shared/utils/codeGenerator.js';
import { resolveContributorGroupFilter } from '../../shared/utils/contributorFilter.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { suggestEvaluationGrade } from '../../shared/utils/grading.js';
import { maskListForUser } from '../../shared/utils/scopeFilter.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { attachMediaSummaryToRecords } from '../attachments/mediaSummary.service.js';
import {
  notifyProjectAcceptedWithCertificate,
  notifyProposalFacultyReviewed,
  notifyProposalOfficeApproved,
  notifyProposalSubmitted,
} from '../system/emailWorkflowNotifications.js';
import { syncProjectDisbursementSummary } from '../disbursements/disbursement.service.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import { assertProposalWindowOpenForUser } from '../system/proposalIntelligence.service.js';
import { getRuntimeSettings } from '../system/systemSetting.service.js';
import { Project, PROJECT_CATEGORIES, RESEARCH_TYPES } from './project.model.js';

const router = Router();
router.use(requireAuth, requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER));
const projectRepo = new BaseRepository(Project, {
  defaultSearchFields: ['titleNormalized', 'code', 'leaderNameNormalized', 'contractNumber', 'assignmentDecisionNo'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
    normalizedNameFields: ['leaderNameNormalized'],
    rawNameFields: ['members.fullName'],
  },
});

const studentProjectMirrorRepo = new BaseRepository(StudentProject, {
  defaultSearchFields: ['titleNormalized', 'code', 'leaderNameNormalized'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['members.personId', 'supervisors.personId', 'councilEvaluation.members.personId'],
    normalizedNameFields: ['leaderNameNormalized'],
    rawNameFields: ['members.fullName', 'supervisors.fullName'],
  },
});

const STATUS_LABELS = {
  de_xuat: 'Đề xuất',
  thuyet_minh: 'Thuyết minh',
  dang_thuc_hien: 'Đang thực hiện',
  tam_dung: 'Tạm dừng',
  huy_bo: 'Hủy bỏ',
  da_nghiem_thu: 'Đã nghiệm thu',
};

const EXCEL_COLUMNS = [
  { key: 'code', header: 'Mã đề tài* (VD: DT-CNTT-2026-001)', width: 26 },
  { key: 'recordCategory', header: 'Phân nhóm (de_tai/nhiem_vu)', width: 24 },
  { key: 'titleVi', header: 'Tên đề tài tiếng Việt*', width: 42 },
  { key: 'titleEn', header: 'Tên tiếng Anh', width: 32 },
  { key: 'level', header: 'Cấp quản lý* (VD: Cấp Trường)', width: 24 },
  { key: 'status', header: 'Trạng thái* (dang_thuc_hien/da_nghiem_thu...)', width: 28 },
  { key: 'field', header: 'Lĩnh vực KHCN', width: 28 },
  { key: 'academicYear', header: 'Năm học (VD: 2026-2027)', width: 20 },
  { key: 'unitCode', header: 'Mã đơn vị (VD: CNTT)', width: 18 },
  { key: 'leaderName', header: 'Họ tên Chủ nhiệm*', width: 26 },
  { key: 'leaderDegree', header: 'Học vị Chủ nhiệm', width: 18 },
  { key: 'budget', header: 'Kinh phí (VNĐ)', width: 18 },
];

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const prefix = req.query.recordCategory === 'nhiem_vu' ? 'NV' : 'DT';
    const code = await suggestNextCodeForModel(Project, {
      prefix,
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'DeTaiKHCN_M04',
      columns: EXCEL_COLUMNS,
      rows: [
        {
          code: 'DT-CNTT-2026-015',
          recordCategory: 'de_tai',
          titleVi: 'Nghiên cứu ứng dụng học máy trong dự báo kết quả học tập sinh viên',
          titleEn: 'Machine learning for student academic performance prediction',
          level: 'Cấp Trường',
          status: 'dang_thuc_hien',
          field: 'Khoa học kỹ thuật và công nghệ',
          academicYear: '2026-2027',
          unitCode: 'CNTT',
          leaderName: 'TS. Nguyễn Văn An',
          leaderDegree: 'Tiến sĩ',
          budget: '45000000',
        },
      ],
      instruction:
        '1. Mã đề tài không được trùng.\n2. Trạng thái nhận một trong các giá trị: de_xuat, thuyet_minh, dang_thuc_hien, tam_dung, huy_bo, da_nghiem_thu.\n3. Mỗi dòng bắt buộc có Họ tên Chủ nhiệm.',
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_De_Tai_KHCN_VHB.xlsx"');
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
      Project.find({}).select('code').lean(),
    ]);
    const unitMap = new Map(units.map((u) => [u.code.toUpperCase(), u]));
    const existingCodes = new Set(existingDocs.map((d) => d.code.toUpperCase()));
    const seenCodes = new Set();

    const preview = await parseAndValidateExcelBuffer(req.file.buffer, {
      columns: EXCEL_COLUMNS,
      validateRow: (raw) => {
        const reasons = [];
        const code = raw.code?.toUpperCase();
        const titleVi = raw.titleVi?.trim();
        const level = raw.level?.trim();
        const status = raw.status?.toLowerCase() || 'dang_thuc_hien';
        const leaderName = raw.leaderName?.trim();

        if (!code) reasons.push('Thiếu mã đề tài');
        else if (existingCodes.has(code)) reasons.push(`Mã "${code}" đã tồn tại`);
        else if (seenCodes.has(code)) reasons.push(`Mã "${code}" lặp lại trong tệp`);

        if (!titleVi) reasons.push('Thiếu tên đề tài tiếng Việt');
        if (!level) reasons.push('Thiếu cấp quản lý');
        if (!PROJECT_STATUSES.includes(status)) reasons.push(`Trạng thái "${raw.status}" không hợp lệ`);
        if (!leaderName) reasons.push('Thiếu họ tên Chủ nhiệm đề tài');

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

        const budget = raw.budget === '' ? 0 : Number(raw.budget);
        if (Number.isNaN(budget) || budget < 0) reasons.push('Kinh phí phải là số >= 0');

        if (reasons.length > 0) return { ok: false, reasons };

        seenCodes.add(code);
        return {
          ok: true,
          data: {
            code,
            recordCategory: raw.recordCategory === 'nhiem_vu' ? 'nhiem_vu' : 'de_tai',
            titleVi,
            titleEn: raw.titleEn || '',
            level,
            status,
            field: raw.field || '',
            academicYear: raw.academicYear || '2026-2027',
            unitId,
            unitName,
            budget,
            members: [
              {
                fullName: leaderName,
                academicDegree: raw.leaderDegree || '',
                unitName,
                role: 'chu_nhiem',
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

    const docs = rows.map((r) => ({
      ...r,
      code: String(r.code).toUpperCase(),
      titleNormalized: normalizeVietnamese(r.titleVi),
      leaderNameNormalized: normalizeVietnamese(r.members?.[0]?.fullName || ''),
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    }));

    const inserted = await Project.insertMany(docs, { ordered: false });

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M04',
      summary: `Nhập thành công ${inserted.length} đề tài/nhiệm vụ KHCN từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${inserted.length} đề tài/nhiệm vụ KHCN.`,
      data: { importedCount: inserted.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, status, level, unitId, academicYear, actorGroup = 'lecturer' } = req.query;
    const filters = {};
    if (status) filters.status = status;
    if (level) filters.level = level;
    if (unitId) filters.unitId = unitId;
    if (academicYear) filters.academicYear = academicYear;

    const studentFilters = {};
    if (status) studentFilters.status = status;
    if (unitId) studentFilters.unitId = unitId;
    if (academicYear) studentFilters.academicYear = academicYear;

    const includeLecturers = actorGroup !== 'student';
    const includeStudents = actorGroup === 'student' || actorGroup === 'all';

    const [rawProjects, rawStudentProjects] = await Promise.all([
      includeLecturers
        ? Project.find(
            projectRepo.buildScopedQuery({
              filters,
              keyword,
              user: req.user,
              viewScope: req.query.viewScope,
            })
          )
            .populate('unitId', 'code name')
            .sort({ createdAt: -1 })
            .limit(5000)
            .lean()
        : Promise.resolve([]),
      includeStudents
        ? StudentProject.find(
            studentProjectMirrorRepo.buildScopedQuery({
              filters: studentFilters,
              keyword,
              user: req.user,
              viewScope: req.query.viewScope,
            })
          )
            .populate('unitId', 'code name')
            .sort({ createdAt: -1 })
            .limit(5000)
            .lean()
        : Promise.resolve([]),
    ]);

    const items = [
      ...maskListForUser(rawProjects, req.user).map((p) => ({
        ...p,
        actorLabel: 'Giảng viên',
      })),
      ...maskListForUser(rawStudentProjects, req.user).map((sp) => ({
        ...sp,
        level: 'NCKH Sinh viên',
        actorLabel: 'Sinh viên',
      })),
    ];

    const buffer = await buildExcelBuffer({
      sheetName: 'DanhSachDeTai_M04',
      reportTitle:
        actorGroup === 'student'
          ? 'BÁO CÁO TỔNG HỢP ĐỀ TÀI NGHIÊN CỨU KHOA HỌC SINH VIÊN'
          : actorGroup === 'all'
            ? 'BÁO CÁO TỔNG HỢP ĐỀ TÀI NGHIÊN CỨU KHOA HỌC (GIẢNG VIÊN & SINH VIÊN)'
            : 'BÁO CÁO TỔNG HỢP ĐỀ TÀI VÀ NHIỆM VỤ KHOA HỌC CÔNG NGHỆ',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã đề tài', width: 22 },
        { key: 'actorLabel', header: 'Đối tượng', width: 16 },
        { key: 'titleVi', header: 'Tên đề tài', width: 44 },
        { key: 'leader', header: 'Chủ nhiệm / Trưởng nhóm', width: 26 },
        { key: 'unitName', header: 'Đơn vị quản lý', width: 28 },
        { key: 'level', header: 'Cấp quản lý', width: 20 },
        { key: 'academicYear', header: 'Năm học', width: 14 },
        { key: 'statusLabel', header: 'Trạng thái', width: 18 },
        { key: 'gradeLabel', header: 'Xếp loại nghiệm thu', width: 20 },
        { key: 'budget', header: 'Kinh phí (VNĐ)', width: 18 },
      ],
      rows: items.map((p, i) => {
        const leader =
          (p.members || []).find((m) => m.role === 'chu_nhiem' || m.role === 'truong_nhom') ||
          p.members?.[0];
        return {
          stt: i + 1,
          code: p.code,
          actorLabel: p.actorLabel,
          titleVi: p.titleVi,
          leader: leader ? [leader.academicDegree, leader.fullName].filter(Boolean).join(' ') : '',
          unitName: p.unitId?.name || '',
          level: p.level,
          academicYear: p.academicYear,
          statusLabel: STATUS_LABELS[p.status] || p.status,
          gradeLabel: p.councilEvaluation?.gradeLabel || '',
          budget: p.budget ?? 0,
        };
      }),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_De_Tai_KHCN_VHB.xlsx"');
    return res.send(buffer);
  })
);

const snapshotMemberSchema = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên thành viên'),
  code: z.string().optional().default(''),
  academicDegree: z.string().optional().default(''),
  unitName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  role: z.string().trim().min(1, 'Thiếu vai trò'),
  score: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.number().min(0, 'Điểm >= 0').max(100, 'Điểm <= 100').nullable().optional()
  ),
  comment: z.string().optional().default(''),
});

const councilSchema = z
  .object({
    decisionNumber: z.string().trim().optional().default(''),
    decisionDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    members: z.array(snapshotMemberSchema).optional().default([]),
    averageScore: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().min(0, 'Điểm >= 0').max(100, 'Điểm <= 100').nullable().optional()
    ),
    gradeCode: z.string().optional().default(''),
    gradeLabel: z.string().optional().default(''),
    notes: z.string().optional().default(''),
  })
  .superRefine((council, ctx) => {
    const seenPeople = new Set();
    for (const m of council.members || []) {
      const key = m.personId ? String(m.personId) : m.fullName.toLowerCase();
      if (seenPeople.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['members'],
          message: `Thành viên hội đồng "${m.fullName}" bị lặp lại nhiều vai trò trong cùng hội đồng.`,
        });
        break;
      }
      seenPeople.add(key);
    }
  });

const extensionItemSchema = z.object({
  extensionNo: z.preprocess((v) => Number(v) || 1, z.number().int().min(1).max(3)),
  decisionNo: z.string().trim().optional().default(''),
  previousEndDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
  extendedEndDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
  extendedMonths: z.preprocess((v) => Number(v) || 3, z.number().int().min(1).max(24)),
  reason: z.string().trim().optional().default(''),
});

const partnerOrgZod = z.object({
  name: z.string().trim().optional().default(''),
  organizationType: z.string().trim().optional().default(''),
  contactPerson: z.string().trim().optional().default(''),
  phone: z.string().trim().optional().default(''),
  address: z.string().trim().optional().default(''),
  transferContent: z.string().trim().optional().default(''),
});

const thesisDetailsZod = z.object({
  urgencyAndOverview: z.string().trim().optional().default(''),
  objectives: z.string().trim().optional().default(''),
  scopeAndSubjects: z.string().trim().optional().default(''),
  methodology: z.string().trim().optional().default(''),
  expectedImpact: z.string().trim().optional().default(''),
});

const projectBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã đề tài'),
    recordCategory: z.enum(PROJECT_CATEGORIES).default('de_tai'),
    titleVi: z.string().trim().min(3, 'Vui lòng nhập tên đề tài tiếng Việt'),
    titleEn: z.string().trim().optional().default(''),
    level: z.string().trim().min(1, 'Vui lòng chọn cấp quản lý'),
    status: z.enum(PROJECT_STATUSES).default('dang_thuc_hien'),
    field: z.string().trim().optional().default(''),
    researchTypes: z.array(z.enum(RESEARCH_TYPES)).optional().default(['ung_dung']),
    academicYear: z.string().trim().optional().default('2026-2027'),
    startDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    endDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    durationMonths: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? 12 : Number(v)),
      z.number().int().min(1).max(60).optional().default(12)
    ),
    contractNumber: z.string().trim().optional().default(''),
    contractSignedDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    assignmentDecisionNo: z.string().trim().optional().default(''),
    assignmentDecisionDate: z.preprocess((v) => (v === '' ? null : v), z.coerce.date().nullable().optional()),
    midtermReportStatus: z
      .enum(['chua_den_ky', 'da_nop', 'dat_yeu_cau', 'can_bo_sung'])
      .optional()
      .default('chua_den_ky'),
    unitId: z.string().nullable().optional(),
    hostOrganization: z
      .object({
        name: z.string().trim().optional().default('Trường Đại học Victoria Hòa Bình'),
        phone: z.string().trim().optional().default(''),
        email: z
          .string()
          .trim()
          .optional()
          .default('')
          .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email tổ chức chủ trì không hợp lệ'),
        address: z.string().trim().optional().default(''),
        headName: z.string().trim().optional().default(''),
      })
      .optional(),
    partnerOrganization: partnerOrgZod.optional(),
    thesisDetails: thesisDetailsZod.optional(),
    extensions: z.array(extensionItemSchema).max(3).optional().default([]),
    members: z.array(snapshotMemberSchema).min(1, 'Đề tài cần ít nhất 1 thành viên (Chủ nhiệm)'),
    councilEvaluation: councilSchema.optional(),
    outputs: z
      .object({
        scientific: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
        training: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
        application: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
      })
      .optional(),
    budget: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : Number(v)), z.number().min(0, 'Kinh phí phải là số không âm')),
    schoolBudget: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
      z.number().min(0).nullable().optional()
    ),
    counterpartBudget: z.preprocess(
      (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
      z.number().min(0).optional().default(0)
    ),
    counterpartSource: z.string().trim().optional().default(''),
    summary: z.string().trim().optional().default(''),
    keywords: z.string().trim().optional().default(''),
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
    const leaders = (data.members || []).filter((m) => m.role === 'chu_nhiem');
    if (leaders.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['members'],
        message: 'Đề tài bắt buộc phải có đúng 01 Chủ nhiệm.',
      });
    }
  });

const normalizeCouncilGrade = (councilEvaluation) => {
  if (!councilEvaluation) return undefined;
  const next = { ...councilEvaluation };
  const autoAvg = computeCouncilAverageFromMembers(next.members);
  if (autoAvg !== null) {
    next.averageScore = autoAvg;
  }
  if (next.averageScore !== null && next.averageScore !== undefined) {
    const suggested = suggestEvaluationGrade(next.averageScore, 'project');
    if (suggested) {
      next.gradeCode = suggested.code;
      next.gradeLabel = suggested.label;
    }
  }
  return next;
};

const enrichProjectFlags = (doc) => ({
  ...doc,
  isSettlementLocked: isProjectLockedAfterSettlement(doc),
});

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      status,
      paymentStatus,
      level,
      field,
      unitId,
      academicYear,
      recordCategory,
      proposalStage,
      actorGroup,
      contributorGroup,
      viewScope,
      sortBy,
      includeDeleted,
    } = req.query;

    const mapStudentProjItem = (sp) => ({
      ...sp,
      actorGroup: 'student',
      refModule: 'M05',
      recordCategory: 'nckh_sinh_vien',
      level:
        sp.projectType === 'khoi_nghiep'
          ? 'Dự án Khởi nghiệp SV'
          : 'NCKH Sinh viên',
      isSettlementLocked: isProjectLockedAfterSettlement(sp),
    });

    // Chế độ lọc Đề tài Sinh viên (M05) hoặc Tất cả Đề tài Khoa (GV + SV) ngay tại trang Đề tài
    if (actorGroup === 'student') {
      const stuFilters = {};
      if (status) stuFilters.status = status;
      if (paymentStatus) stuFilters.paymentStatus = paymentStatus;
      if (field) stuFilters.field = field;
      if (unitId) stuFilters.unitId = unitId;
      if (academicYear) stuFilters.academicYear = academicYear;
      if (proposalStage && PROPOSAL_STAGES.includes(proposalStage)) {
        stuFilters['proposalWorkflow.stage'] = proposalStage;
      }

      const stuResult = await studentProjectMirrorRepo.paginate({
        page,
        limit,
        keyword,
        filters: stuFilters,
        populate: { path: 'unitId', select: 'code name' },
        includeDeleted: includeDeleted === 'true',
        sort: { updatedAt: -1 },
        sortBy,
        user: req.user,
        viewScope,
      });

      const enrichedStu = await attachMediaSummaryToRecords(
        stuResult.items.map(mapStudentProjItem),
        'M05'
      );

      return sendSuccess(res, {
        data: enrichedStu,
        meta: stuResult.meta,
      });
    }

    if (actorGroup === 'all') {
      const safePage = Math.max(1, Number(page) || PAGINATION.DEFAULT_PAGE);
      const safeLimit = Math.min(
        PAGINATION.MAX_LIMIT,
        Math.max(PAGINATION.MIN_LIMIT, Number(limit) || PAGINATION.DEFAULT_LIMIT)
      );
      const commonFilters = {};
      if (status) commonFilters.status = status;
      if (paymentStatus) commonFilters.paymentStatus = paymentStatus;
      if (field) commonFilters.field = field;
      if (unitId) commonFilters.unitId = unitId;
      if (academicYear) commonFilters.academicYear = academicYear;
      if (proposalStage && PROPOSAL_STAGES.includes(proposalStage)) {
        commonFilters['proposalWorkflow.stage'] = proposalStage;
      }

      const projFilters = { ...commonFilters };
      if (level) projFilters.level = level;
      if (recordCategory) projFilters.recordCategory = recordCategory;

      const projQuery = projectRepo.buildScopedQuery({
        filters: projFilters,
        keyword,
        includeDeleted: includeDeleted === 'true',
        user: req.user,
        viewScope,
      });
      const stuQuery =
        recordCategory && ['de_tai', 'nhiem_vu'].includes(recordCategory)
          ? { _id: null }
          : studentProjectMirrorRepo.buildScopedQuery({
              filters: commonFilters,
              keyword,
              includeDeleted: includeDeleted === 'true',
              user: req.user,
              viewScope,
            });

      const resolvedSort = resolveSafeSort(sortBy, { updatedAt: -1 });
      const fetchCap = safePage * safeLimit;

      const [projDocs, projTotal, stuDocs, stuTotal] = await Promise.all([
        Project.find(projQuery)
          .populate('unitId', 'code name')
          .sort(resolvedSort)
          .limit(fetchCap)
          .lean(),
        Project.countDocuments(projQuery),
        StudentProject.find(stuQuery)
          .populate('unitId', 'code name')
          .sort(resolvedSort)
          .limit(fetchCap)
          .lean(),
        StudentProject.countDocuments(stuQuery),
      ]);

      const maskedProj = maskListForUser(projDocs, req.user).map((p) => ({
        ...enrichProjectFlags(p),
        actorGroup: 'lecturer',
        refModule: 'M04',
      }));
      const maskedStu = maskListForUser(stuDocs, req.user).map(mapStudentProjItem);

      const merged = [...maskedProj, ...maskedStu].sort((a, b) => {
        if (sortBy === 'code_asc') return String(a.code || '').localeCompare(String(b.code || ''));
        if (sortBy === 'code_desc') return String(b.code || '').localeCompare(String(a.code || ''));
        if (sortBy === 'budget_desc') return (Number(b.budget) || 0) - (Number(a.budget) || 0);
        if (sortBy === 'budget_asc') return (Number(a.budget) || 0) - (Number(b.budget) || 0);
        if (sortBy === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
        if (sortBy === 'newest') return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
      });

      const total = projTotal + stuTotal;
      const paged = await attachMediaSummaryToRecords(
        merged.slice((safePage - 1) * safeLimit, safePage * safeLimit),
        'M04'
      );

      return sendSuccess(res, {
        data: paged,
        meta: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.max(1, Math.ceil(total / safeLimit)),
          countsByActor: {
            lecturer: projTotal,
            student: stuTotal,
          },
        },
      });
    }

    const filters = {};
    if (status) filters.status = status;
    if (paymentStatus) filters.paymentStatus = paymentStatus;
    if (level) filters.level = level;
    if (field) filters.field = field;
    if (unitId) filters.unitId = unitId;
    if (academicYear) filters.academicYear = academicYear;
    if (recordCategory) filters.recordCategory = recordCategory;
    if (proposalStage && PROPOSAL_STAGES.includes(proposalStage)) {
      filters['proposalWorkflow.stage'] = proposalStage;
    }

    const extraClauses = await resolveContributorGroupFilter(contributorGroup, {
      arrayPaths: ['members'],
      user: req.user,
      unitId,
    });

    const result = await projectRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      extraClauses,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { updatedAt: -1 },
      sortBy,
      user: req.user,
      viewScope,
    });

    const enrichedProj = await attachMediaSummaryToRecords(
      result.items.map((p) => ({
        ...enrichProjectFlags(p),
        actorGroup: 'lecturer',
        refModule: 'M04',
      })),
      'M04'
    );

    return sendSuccess(res, {
      data: enrichedProj,
      meta: result.meta,
    });
  })
);

// ================= LUỒNG ĐĂNG KÝ ĐỀ TÀI TRỰC TUYẾN 3 CẤP (GV -> TRƯỞNG KHOA -> QLKH&XB) =================

const onlineProposeProjectSchema = z.object({
  recordCategory: z.enum(PROJECT_CATEGORIES).optional().default('de_tai'),
  titleVi: z.string().trim().min(5, 'Vui lòng nhập tên đề tài đề xuất (tối thiểu 5 ký tự)'),
  titleEn: z.string().trim().optional().default(''),
  level: z.string().trim().optional().default('Cấp Trường'),
  field: z.string().trim().optional().default(''),
  researchTypes: z.array(z.enum(RESEARCH_TYPES)).optional().default(['ung_dung']),
  academicYear: z.string().trim().optional().default('2026-2027'),
  durationMonths: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 12 : Number(v)),
    z.number().int().min(3).max(60).optional().default(12)
  ),
  unitId: z.string().nullable().optional(),
  proposedBudget: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0)
  ),
  counterpartBudget: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0).optional().default(0)
  ),
  counterpartSource: z.string().trim().optional().default(''),
  partnerOrganization: partnerOrgZod.optional(),
  thesisDetails: thesisDetailsZod.optional(),
  outputs: z
    .object({
      scientific: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
      training: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
      application: z.object({ enabled: z.boolean().default(false), description: z.string().default('') }).optional(),
    })
    .optional(),
  members: z.array(snapshotMemberSchema).optional().default([]),
  summary: z.string().trim().min(10, 'Vui lòng mô tả tóm tắt mục tiêu & sản phẩm dự kiến của đề xuất'),
  keywords: z.string().trim().optional().default(''),
});

const facultyReviewBodySchema = z.object({
  decision: z.enum(['approved', 'revision_requested']),
  comment: z.string().trim().optional().default(''),
});

const officeApproveBodySchema = z.object({
  decision: z.enum(['approved', 'revision_requested']),
  approvedBudget: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0)
  ),
  officialDecisionNo: z.string().trim().optional().default(''),
  contractNumber: z.string().trim().optional().default(''),
  comment: z.string().trim().optional().default(''),
});

router.post(
  '/propose',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER),
  validate({ body: onlineProposeProjectSchema }),
  asyncHandler(async (req, res) => {
    const runtimeCfg = await getRuntimeSettings();
    const windowCheck = assertProposalWindowOpenForUser(runtimeCfg, req.user);

    const isScopedUser = [ROLES.LECTURER, ROLES.FACULTY_LEADER].includes(req.user.role);
    const targetUnitId = isScopedUser ? req.user.unitId : req.body.unitId || req.user.unitId || null;
    if (!targetUnitId) {
      throw new ApiError(400, 'Tài khoản cần thuộc một Khoa/Đơn vị để gửi đề xuất đề tài trực tuyến.');
    }

    const unitDoc = await Unit.findById(targetUnitId).select('code name').lean();
    const prefix = req.body.recordCategory === 'nhiem_vu' ? 'NV' : 'DT';
    const year = Number(String(req.body.academicYear || '2026-2027').slice(0, 4)) || new Date().getFullYear();
    const code = await suggestNextCodeForModel(Project, {
      prefix,
      unitCode: unitDoc?.code || 'VHB',
      year,
    });

    let members = Array.isArray(req.body.members) ? [...req.body.members] : [];
    const hasLeader = members.some((m) => m.role === 'chu_nhiem');
    if (!hasLeader) {
      members = [
        {
          personId: req.user.personId || null,
          fullName: req.user.fullName || req.user.username,
          unitName: unitDoc?.name || '',
          role: 'chu_nhiem',
        },
        ...members.filter((m) => m.role !== 'chu_nhiem'),
      ];
    }

    const created = await projectRepo.create(
      {
        code,
        recordCategory: req.body.recordCategory,
        titleVi: req.body.titleVi,
        titleEn: req.body.titleEn,
        level: req.body.level,
        status: 'de_xuat',
        field: req.body.field,
        researchTypes: req.body.researchTypes,
        academicYear: req.body.academicYear,
        durationMonths: req.body.durationMonths || 12,
        unitId: targetUnitId,
        members,
        partnerOrganization: req.body.partnerOrganization || {},
        thesisDetails: req.body.thesisDetails || {},
        outputs: req.body.outputs || {},
        budget: 0,
        schoolBudget: 0,
        counterpartBudget: Number(req.body.counterpartBudget) || 0,
        counterpartSource: req.body.counterpartSource || '',
        paymentStatus: 'khong_kinh_phi',
        summary: req.body.summary,
        keywords: req.body.keywords,
        proposalWorkflow: {
          stage: 'faculty_review',
          proposedBudget: Number(req.body.proposedBudget) || 0,
          submittedBy: req.user.sub,
          submittedByName: req.user.fullName || req.user.username,
          submittedAt: new Date(),
          batchName: windowCheck.windowName || '',
          isLateSubmission: Boolean(windowCheck.isLate),
        },
      },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'SUBMIT_PROPOSAL',
      module: 'M04',
      targetId: created._id,
      targetCode: created.code,
      summary: `${req.user.fullName} gửi đề xuất đề tài trực tuyến "${created.titleVi}" (${created.code}) chờ Trưởng khoa sơ duyệt`,
    });

    notifyProposalSubmitted({ projectDoc: created, isStudentProject: false });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã gửi đề xuất đề tài "${created.code}" thành công! Hồ sơ đang chờ Trưởng khoa sơ duyệt cấp Khoa.`,
      data: enrichProjectFlags(created.toObject ? created.toObject() : created),
    });
  })
);

router.patch(
  '/:id/faculty-review',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.FACULTY_LEADER),
  validate({ body: facultyReviewBodySchema }),
  asyncHandler(async (req, res) => {
    const doc = await Project.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy hồ sơ đề xuất đề tài.');
    assertProposalReviewLifecycleAllowed(doc, 'faculty');
    if (
      req.user.role === ROLES.FACULTY_LEADER &&
      String(doc.unitId || '') !== String(req.user.unitId || '')
    ) {
      throw new ApiError(403, 'Bạn chỉ được phép sơ duyệt các đề xuất thuộc Khoa của mình.');
    }

    const isApproved = req.body.decision === 'approved';
    doc.proposalWorkflow = {
      ...(doc.proposalWorkflow?.toObject?.() || doc.proposalWorkflow || {}),
      stage: isApproved ? 'office_review' : 'revision_requested',
      facultyReviewedBy: req.user.sub,
      facultyReviewerName: req.user.fullName || req.user.username,
      facultyReviewedAt: new Date(),
      facultyDecision: req.body.decision,
      facultyComment:
        req.body.comment ||
        (isApproved
          ? 'Hội đồng Khoa nhất trí thông qua thuyết minh sơ bộ, kính chuyển Phòng QLKH&XB xét duyệt.'
          : 'Đề nghị chỉnh sửa, bổ sung thuyết minh theo góp ý của Khoa.'),
    };
    doc.status = isApproved ? 'thuyet_minh' : 'de_xuat';
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'FACULTY_REVIEW_PROPOSAL',
      module: 'M04',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Trưởng khoa ${isApproved ? 'thông qua sơ duyệt' : 'yêu cầu chỉnh sửa'} đề xuất ${doc.code}`,
    });

    notifyProposalFacultyReviewed({
      projectDoc: doc,
      isStudentProject: false,
      isApproved,
      reviewerName: req.user.fullName || req.user.username,
      comment: doc.proposalWorkflow?.facultyComment || '',
    });

    sendSuccess(res, {
      message: isApproved
        ? `Đã thông qua sơ duyệt cấp Khoa cho đề tài ${doc.code} và chuyển lên Phòng QLKH&XB phê duyệt!`
        : `Đã gửi yêu cầu chỉnh sửa đề xuất ${doc.code} về cho Chủ nhiệm đề tài.`,
      data: enrichProjectFlags(doc.toObject()),
    });
  })
);

router.patch(
  '/:id/office-approve',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: officeApproveBodySchema }),
  asyncHandler(async (req, res) => {
    const doc = await Project.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài cần phê duyệt.');
    assertProposalReviewLifecycleAllowed(doc, 'office');

    const isApproved = req.body.decision === 'approved';
    const approvedBudget = isApproved ? Number(req.body.approvedBudget || 0) : 0;

    doc.proposalWorkflow = {
      ...(doc.proposalWorkflow?.toObject?.() || doc.proposalWorkflow || {}),
      stage: isApproved ? 'approved' : 'revision_requested',
      officeReviewedBy: req.user.sub,
      officeReviewerName: req.user.fullName || req.user.username,
      officeReviewedAt: new Date(),
      officeDecision: req.body.decision,
      officialDecisionNo: req.body.officialDecisionNo || '',
      officeComment:
        req.body.comment ||
        (isApproved
          ? `Phòng QLKH&XB chính thức phê duyệt giao thực hiện đề tài với kinh phí ${approvedBudget.toLocaleString('vi-VN')} VNĐ.`
          : 'Đề nghị hoàn thiện lại dự toán và thuyết minh theo yêu cầu của Phòng QLKH&XB.'),
    };

    if (isApproved) {
      doc.status = 'dang_thuc_hien';
      doc.schoolBudget = approvedBudget;
      doc.budget = approvedBudget + (Number(doc.counterpartBudget) || 0);
      doc.paymentStatus = doc.budget > 0 ? 'chua_chi' : 'khong_kinh_phi';
      if (req.body.officialDecisionNo) {
        doc.assignmentDecisionNo = req.body.officialDecisionNo;
        doc.assignmentDecisionDate = new Date();
      }
      if (req.body.contractNumber) {
        doc.contractNumber = req.body.contractNumber;
        doc.contractSignedDate = new Date();
      }
      if (!doc.startDate) {
        doc.startDate = new Date();
        const months = Number(doc.durationMonths) || 12;
        const end = new Date(doc.startDate);
        end.setMonth(end.getMonth() + months);
        doc.endDate = end;
      }
    } else {
      doc.status = 'de_xuat';
    }
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'OFFICE_APPROVE_PROPOSAL',
      module: 'M04',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Phòng QLKH&XB ${isApproved ? `phê duyệt chính thức (${approvedBudget.toLocaleString('vi-VN')} đ)` : 'yêu cầu bổ sung'} đề tài ${doc.code}`,
    });

    notifyProposalOfficeApproved({
      projectDoc: doc,
      isStudentProject: false,
      isApproved,
      approvedBudget,
      officialDecisionNo: req.body.officialDecisionNo || '',
      contractNumber: req.body.contractNumber || '',
      reviewerName: req.user.fullName || 'Phòng Quản lý Khoa học & Xuất bản',
      comment: doc.proposalWorkflow?.officeComment || '',
    });

    sendSuccess(res, {
      message: isApproved
        ? `Phê duyệt chính thức đề tài ${doc.code} thành công (Kinh phí cấp: ${approvedBudget.toLocaleString('vi-VN')} VNĐ)!`
        : `Đã trả hồ sơ ${doc.code} để bổ sung chỉnh sửa.`,
      data: enrichProjectFlags(doc.toObject()),
    });
  })
);

router.post(
  '/:id/toggle-lock',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const doc = await Project.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đề tài.');
    doc.isUnlockedByAdmin = !doc.isUnlockedByAdmin;
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'TOGGLE_RECORD_LOCK',
      module: 'M04',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Quản trị viên ${doc.isUnlockedByAdmin ? 'mở khóa điều chỉnh' : 'khóa bảo vệ quyết toán'} đề tài ${doc.code}`,
    });

    sendSuccess(res, {
      message: doc.isUnlockedByAdmin
        ? `Đã mở khóa tạm thời cho phép điều chỉnh thành viên/kinh phí đề tài ${doc.code}.`
        : `Đã khóa bảo vệ toàn vẹn quyết toán đề tài ${doc.code}.`,
      data: enrichProjectFlags(doc.toObject()),
    });
  })
);

router.get(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const doc = await projectRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
      user: req.user,
    });
    const withMedia = await attachMediaSummaryToRecords(enrichProjectFlags(doc), 'M04');
    sendSuccess(res, { data: withMedia });
  })
);

function normalizeBudgetFields(payload) {
  const counterpart = Math.max(0, Number(payload.counterpartBudget) || 0);
  const rawTotal = Math.max(0, Number(payload.budget) || 0);
  const hasExplicitSchool =
    payload.schoolBudget !== null && payload.schoolBudget !== undefined;
  const school = hasExplicitSchool
    ? Math.max(0, Number(payload.schoolBudget) || 0)
    : Math.max(0, rawTotal - counterpart);
  const finalTotal = hasExplicitSchool ? school + counterpart : Math.max(rawTotal, school + counterpart);
  return {
    ...payload,
    schoolBudget: school,
    counterpartBudget: counterpart,
    budget: finalTotal,
  };
}

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: projectBodySchema }),
  asyncHandler(async (req, res) => {
    const payload = normalizeBudgetFields({
      ...req.body,
      code: req.body.code.toUpperCase(),
      unitId: req.body.unitId || null,
      councilEvaluation: normalizeCouncilGrade(req.body.councilEvaluation),
    });

    const conflicts = detectCouncilMemberConflicts(payload.members, payload.councilEvaluation?.members);
    if (!payload.budget || Number(payload.budget) <= 0) {
      payload.paymentStatus = 'khong_kinh_phi';
    }
    const created = await projectRepo.create(payload, req.user.sub);

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M04',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm mới đề tài/nhiệm vụ KHCN "${created.titleVi}" (${created.code})`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message:
        conflicts.length > 0
          ? `Đã lưu đề tài. Cảnh báo xung đột: Phát hiện ${conflicts.length} thành viên hội đồng trùng với nhóm thực hiện đề tài.`
          : 'Thêm mới đề tài KHCN thành công.',
      data: created,
      meta: conflicts.length > 0 ? { councilConflicts: conflicts.map((c) => c.fullName) } : null,
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: projectBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const payload = normalizeBudgetFields({
      ...rest,
      code: rest.code.toUpperCase(),
      unitId: rest.unitId || null,
      councilEvaluation: normalizeCouncilGrade(rest.councilEvaluation),
    });

    const currentDoc = await projectRepo.findByIdOrFail(req.params.id, { lean: true });
    assertSettlementLockNotViolated(currentDoc, payload, req.user);
    assertValidProjectStatusTransition(currentDoc, payload);
    await assertConversionLockedStatusNotRegressed({
      recordDoc: currentDoc,
      nextStatus: payload.status,
      eligibleStatuses: ['da_nghiem_thu'],
    });
    if (
      Number(payload.budget || 0) < Number(currentDoc.disbursedAmount || 0)
    ) {
      throw new ApiError(
        400,
        `Không thể giảm Kinh phí duyệt (${Number(payload.budget || 0).toLocaleString('vi-VN')} đ) xuống thấp hơn số tiền đã giải ngân (${Number(currentDoc.disbursedAmount).toLocaleString('vi-VN')} đ).`
      );
    }

    const conflicts = detectCouncilMemberConflicts(payload.members, payload.councilEvaluation?.members);
    const updated = await projectRepo.updateById(req.params.id, payload, {
      actorId: req.user.sub,
      expectedUpdatedAt,
    });
    await syncLinkedDisbursementsAfterProjectUpdate('M04', updated);
    await syncProjectDisbursementSummary('M04', updated._id);
    const refreshed = await Project.findById(updated._id).lean();

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M04',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật đề tài/nhiệm vụ KHCN "${updated.titleVi}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });

    notifyProjectAcceptedWithCertificate({
      previousStatus: currentDoc?.status,
      updatedDoc: refreshed || updated,
      isStudentProject: false,
    });

    sendSuccess(res, {
      message:
        conflicts.length > 0
          ? `Đã cập nhật đề tài. Cảnh báo xung đột: Có ${conflicts.length} thành viên hội đồng trùng nhóm thực hiện.`
          : 'Cập nhật đề tài KHCN thành công.',
      data: enrichProjectFlags(refreshed || updated.toObject?.() || updated),
      meta: conflicts.length > 0 ? { councilConflicts: conflicts.map((c) => c.fullName) } : null,
    });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await projectRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeProjectSoftDelete({
      refModule: 'M04',
      projectDoc: existing,
      actorId: req.user.sub,
    });
    const deleted = await projectRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M04',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm đề tài KHCN "${deleted.titleVi}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa đề tài KHCN và các chứng từ nháp liên quan.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await projectRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await projectRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M04',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M04',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục đề tài KHCN "${restored.titleVi}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục đề tài KHCN.', data: restored });
  })
);

export default router;

