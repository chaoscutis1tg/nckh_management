import { Router } from 'express';
import { z } from 'zod';
import { PROJECT_STATUSES } from '../../config/constants.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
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
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../../shared/utils/excel.service.js';
import { suggestEvaluationGrade } from '../../shared/utils/grading.js';
import { maskListForUser } from '../../shared/utils/scopeFilter.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { attachMediaSummaryToRecords } from '../attachments/mediaSummary.service.js';
import { syncProjectDisbursementSummary } from '../disbursements/disbursement.service.js';
import {
  notifyProjectAcceptedWithCertificate,
  notifyProposalFacultyReviewed,
  notifyProposalOfficeApproved,
  notifyProposalSubmitted,
} from '../system/emailWorkflowNotifications.js';
import { recordAudit } from '../system/auditLog.service.js';
import { assertProposalWindowOpenForUser } from '../system/proposalIntelligence.service.js';
import { getRuntimeSettings } from '../system/systemSetting.service.js';
import {
  EXTERNAL_AWARD_LEVELS,
  SCHOOL_AWARD_LEVELS,
  STUDENT_PROJECT_TYPES,
  StudentProject,
} from './studentProject.model.js';

const router = Router();
const studentProjectRepo = new BaseRepository(StudentProject, {
  defaultSearchFields: ['titleNormalized', 'code', 'leaderNameNormalized'],
  scopeConfig: {
    allowUnitBrowse: true,
    personIdFields: ['members.personId', 'supervisors.personId', 'councilEvaluation.members.personId'],
    normalizedNameFields: ['leaderNameNormalized'],
    rawNameFields: ['members.fullName', 'supervisors.fullName'],
  },
});

const AWARD_LABELS = {
  nhat: 'Giải Nhất',
  nhi: 'Giải Nhì',
  ba: 'Giải Ba',
  khuyen_khich: 'Khuyến khích',
  khong_dat: 'Không đạt giải',
  khong_tham_du: 'Không được chọn tham dự',
};

const EXCEL_COLUMNS = [
  { key: 'code', header: 'Mã đề tài SV* (VD: SV-CNTT-2026-001)', width: 28 },
  { key: 'titleVi', header: 'Tên đề tài NCKH Sinh viên*', width: 42 },
  { key: 'academicYear', header: 'Năm học* (VD: 2026-2027)', width: 20 },
  { key: 'unitCode', header: 'Mã Khoa/Viện (VD: CNTT)', width: 22 },
  { key: 'projectType', header: 'Loại hình (de_tai_nckh/khoi_nghiep/khac)', width: 28 },
  { key: 'status', header: 'Trạng thái (dang_thuc_hien/da_nghiem_thu...)', width: 26 },
  { key: 'leaderName', header: 'Họ tên SV Chủ nhiệm*', width: 26 },
  { key: 'leaderCode', header: 'Mã SV Chủ nhiệm', width: 18 },
  { key: 'leaderClass', header: 'Lớp SV Chủ nhiệm', width: 18 },
  { key: 'supervisorName', header: 'Giảng viên hướng dẫn 1', width: 26 },
  { key: 'schoolAward', header: 'Giải cấp Trường (nhat/nhi/ba/khuyen_khich)', width: 26 },
  { key: 'budget', header: 'Kinh phí (VNĐ)', width: 18 },
];

router.get(
  '/suggest-code',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const code = await suggestNextCodeForModel(StudentProject, {
      prefix: 'SV',
      unitCode: req.query.unitCode || '',
      year: req.query.year || new Date().getFullYear(),
    });
    sendSuccess(res, { data: { code } });
  })
);

// ================= UC09 & UC10: EXCEL NCKH SINH VIÊN =================

router.get(
  '/excel/template',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (_req, res) => {
    const buffer = await buildExcelBuffer({
      sheetName: 'NCKHSinhVien_M05',
      columns: EXCEL_COLUMNS,
      rows: [
        {
          code: 'SV-CNTT-2026-010',
          titleVi: 'Xây dựng trợ lý học tập thông minh dựa trên mô hình ngôn ngữ lớn cho sinh viên VHB',
          academicYear: '2026-2027',
          unitCode: 'CNTT',
          projectType: 'de_tai_nckh',
          status: 'dang_thuc_hien',
          leaderName: 'Đỗ Văn Khoa',
          leaderCode: 'SV-CNTT-2026-001',
          leaderClass: 'K18-CNTT',
          supervisorName: 'TS. Nguyễn Văn An',
          schoolAward: 'nhat',
          budget: '10000000',
        },
      ],
      instruction:
        '1. Mã đề tài sinh viên không được trùng.\n2. Giải cấp Trường nhận: nhat, nhi, ba, khuyen_khich, khong_dat (hoặc để trống).',
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Mau_Nhap_NCKH_Sinh_Vien_VHB.xlsx"');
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
      StudentProject.find({}).select('code').lean(),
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
        const leaderName = raw.leaderName?.trim();
        const status = raw.status?.toLowerCase() || 'dang_thuc_hien';
        const projectType = raw.projectType?.toLowerCase() || 'de_tai_nckh';
        const schoolAward = raw.schoolAward?.toLowerCase() || '';

        if (!code) reasons.push('Thiếu mã đề tài');
        else if (existingCodes.has(code)) reasons.push(`Mã "${code}" đã tồn tại`);
        else if (seenCodes.has(code)) reasons.push(`Mã "${code}" lặp lại trong tệp`);

        if (!titleVi) reasons.push('Thiếu tên đề tài');
        if (!leaderName) reasons.push('Thiếu họ tên SV Chủ nhiệm');
        if (!PROJECT_STATUSES.includes(status)) reasons.push(`Trạng thái "${raw.status}" không hợp lệ`);
        if (!STUDENT_PROJECT_TYPES.includes(projectType)) reasons.push(`Loại hình "${raw.projectType}" không hợp lệ`);
        if (!SCHOOL_AWARD_LEVELS.includes(schoolAward)) reasons.push(`Giải thưởng "${raw.schoolAward}" không hợp lệ`);

        let unitId = null;
        let unitName = '';
        if (raw.unitCode) {
          const u = unitMap.get(raw.unitCode.toUpperCase());
          if (!u) reasons.push(`Mã Khoa/Viện "${raw.unitCode}" không tồn tại`);
          else {
            unitId = u._id;
            unitName = u.name;
          }
        }

        const budget = raw.budget === '' ? 0 : Number(raw.budget);
        if (Number.isNaN(budget) || budget < 0) reasons.push('Kinh phí phải >= 0');

        if (reasons.length > 0) return { ok: false, reasons };

        seenCodes.add(code);
        return {
          ok: true,
          data: {
            code,
            titleVi,
            academicYear: raw.academicYear || '2026-2027',
            unitId,
            unitName,
            projectType,
            status,
            budget,
            members: [
              {
                fullName: leaderName,
                code: raw.leaderCode || '',
                studentClass: raw.leaderClass || '',
                role: 'chu_nhiem',
              },
            ],
            supervisors: raw.supervisorName
              ? [{ fullName: raw.supervisorName.trim(), unitName, role: 'gvhd_1' }]
              : [],
            awards: { schoolAward },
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

    const inserted = await StudentProject.insertMany(docs, { ordered: false });

    await recordAudit(req, {
      action: 'IMPORT_EXCEL',
      module: 'M05',
      summary: `Nhập thành công ${inserted.length} đề tài NCKH Sinh viên từ Excel`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã nhập thành công ${inserted.length} đề tài NCKH Sinh viên.`,
      data: { importedCount: inserted.length },
    });
  })
);

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, status, unitId, academicYear } = req.query;
    const filters = {};
    if (status) filters.status = status;
    if (unitId) filters.unitId = unitId;
    if (academicYear) filters.academicYear = academicYear;

    const query = studentProjectRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
      viewScope: req.query.viewScope,
    });

    const rawItems = await StudentProject.find(query)
      .populate('unitId', 'code name')
      .sort({ createdAt: -1 })
      .limit(5000)
      .lean();
    const items = maskListForUser(rawItems, req.user);

    const buffer = await buildExcelBuffer({
      sheetName: 'NCKHSinhVien_VHB',
      reportTitle: 'BÁO CÁO TỔNG HỢP ĐỀ TÀI NGHIÊN CỨU KHOA HỌC VÀ KHỞI NGHIỆP SINH VIÊN',
      reporterName: req.user?.fullName || '',
      columns: [
        { key: 'stt', header: 'STT', width: 8 },
        { key: 'code', header: 'Mã đề tài', width: 22 },
        { key: 'titleVi', header: 'Tên đề tài NCKH Sinh viên', width: 44 },
        { key: 'leader', header: 'SV Chủ nhiệm', width: 26 },
        { key: 'supervisors', header: 'Giảng viên hướng dẫn', width: 28 },
        { key: 'unitName', header: 'Khoa / Viện', width: 26 },
        { key: 'academicYear', header: 'Năm học', width: 14 },
        { key: 'gradeLabel', header: 'Xếp loại HĐ', width: 18 },
        { key: 'awards', header: 'Giải thưởng', width: 26 },
      ],
      rows: items.map((p, i) => {
        const leader = (p.members || []).find((m) => m.role === 'chu_nhiem');
        const awardSummary = [
          p.awards?.schoolAward ? `Trường: ${AWARD_LABELS[p.awards.schoolAward]}` : '',
          p.awards?.ministryAward ? `Bộ: ${AWARD_LABELS[p.awards.ministryAward]}` : '',
          p.awards?.eurekaAward ? `Eureka: ${AWARD_LABELS[p.awards.eurekaAward]}` : '',
        ]
          .filter(Boolean)
          .join('; ');

        return {
          stt: i + 1,
          code: p.code,
          titleVi: p.titleVi,
          leader: leader ? `${leader.fullName}${leader.studentClass ? ` (${leader.studentClass})` : ''}` : '',
          supervisors: (p.supervisors || []).map((s) => s.fullName).join(', '),
          unitName: p.unitId?.name || '',
          academicYear: p.academicYear,
          gradeLabel: p.councilEvaluation?.gradeLabel || '',
          awards: awardSummary,
        };
      }),
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Danh_Sach_NCKH_Sinh_Vien_VHB.xlsx"');
    return res.send(buffer);
  })
);

// ================= CRUD FORM F02 =================

const studentMemberZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên sinh viên'),
  code: z.string().optional().default(''),
  studentClass: z.string().optional().default(''),
  cohort: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  email: z.string().optional().default(''),
  role: z.enum(['chu_nhiem', 'thanh_vien']).default('thanh_vien'),
});

const snapshotZod = z.object({
  personId: z.string().nullable().optional(),
  fullName: z.string().trim().min(2, 'Thiếu họ tên'),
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

const studentProjectBodySchema = z
  .object({
    code: z.string().trim().min(2, 'Vui lòng nhập mã đề tài sinh viên'),
    titleVi: z.string().trim().min(3, 'Vui lòng nhập tên đề tài tiếng Việt'),
    titleEn: z.string().trim().optional().default(''),
    field: z.string().trim().optional().default(''),
    projectType: z.enum(STUDENT_PROJECT_TYPES).default('de_tai_nckh'),
    status: z.enum(PROJECT_STATUSES).default('dang_thuc_hien'),
    academicYear: z.string().trim().min(4, 'Vui lòng nhập năm học'),
    unitId: z.string().nullable().optional(),
    members: z.array(studentMemberZod).min(1, 'Cần ít nhất 1 sinh viên thực hiện'),
    supervisors: z.array(snapshotZod).max(2, 'Tối đa 02 Giảng viên hướng dẫn').optional().default([]),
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
    awards: z
      .object({
        schoolAward: z.enum(SCHOOL_AWARD_LEVELS).optional().default(''),
        ministryAward: z.enum(EXTERNAL_AWARD_LEVELS).optional().default(''),
        eurekaAward: z.enum(EXTERNAL_AWARD_LEVELS).optional().default(''),
        otherAward: z.string().trim().optional().default(''),
      })
      .optional(),
    outputsText: z.string().trim().optional().default(''),
    budget: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : Number(v)), z.number().min(0)),
    summary: z.string().trim().optional().default(''),
    keywords: z.string().trim().optional().default(''),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const leaders = (data.members || []).filter((m) => m.role === 'chu_nhiem');
    if (leaders.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['members'],
        message: 'Đề tài sinh viên bắt buộc có đúng 01 SV Chủ nhiệm.',
      });
    }
  });

const normalizeCouncil = (council) => {
  if (!council) return undefined;
  const next = { ...council };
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

const enrichStudentProjectFlags = (doc) => ({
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
      projectType,
      proposalStage,
      unitId,
      academicYear,
      sortBy,
      includeDeleted,
    } = req.query;
    const filters = {};
    if (status) filters.status = status;
    if (paymentStatus) filters.paymentStatus = paymentStatus;
    if (projectType) filters.projectType = projectType;
    if (unitId) filters.unitId = unitId;
    if (academicYear) filters.academicYear = academicYear;
    if (proposalStage && PROPOSAL_STAGES.includes(proposalStage)) {
      filters['proposalWorkflow.stage'] = proposalStage;
    }

    const result = await studentProjectRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      populate: { path: 'unitId', select: 'code name' },
      includeDeleted: includeDeleted === 'true',
      sort: { updatedAt: -1 },
      sortBy,
      user: req.user,
      viewScope: req.query.viewScope,
    });
    const enrichedItems = await attachMediaSummaryToRecords(
      result.items.map(enrichStudentProjectFlags),
      'M05'
    );
    sendSuccess(res, {
      data: enrichedItems,
      meta: result.meta,
    });
  })
);

// ================= LUỒNG ĐĂNG KÝ ĐỀ TÀI NCKH SINH VIÊN TRỰC TUYẾN 3 CẤP =================

const onlineProposeStudentProjectSchema = z.object({
  projectType: z.enum(STUDENT_PROJECT_TYPES).optional().default('de_tai_nckh'),
  titleVi: z.string().trim().min(5, 'Vui lòng nhập tên đề tài sinh viên đề xuất (tối thiểu 5 ký tự)'),
  titleEn: z.string().trim().optional().default(''),
  field: z.string().trim().optional().default(''),
  academicYear: z.string().trim().optional().default('2026-2027'),
  unitId: z.string().nullable().optional(),
  proposedBudget: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0)
  ),
  members: z.array(studentMemberZod).optional().default([]),
  supervisors: z.array(snapshotZod).max(2).optional().default([]),
  summary: z.string().trim().min(10, 'Vui lòng mô tả tóm tắt mục tiêu & sản phẩm dự kiến của nhóm SV'),
  keywords: z.string().trim().optional().default(''),
});

const stuFacultyReviewSchema = z.object({
  decision: z.enum(['approved', 'revision_requested']),
  comment: z.string().trim().optional().default(''),
});

const stuOfficeApproveSchema = z.object({
  decision: z.enum(['approved', 'revision_requested']),
  approvedBudget: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 0 : Number(v)),
    z.number().min(0)
  ),
  officialDecisionNo: z.string().trim().optional().default(''),
  comment: z.string().trim().optional().default(''),
});

router.post(
  '/propose',
  requireAuth,
  validate({ body: onlineProposeStudentProjectSchema }),
  asyncHandler(async (req, res) => {
    const runtimeCfg = await getRuntimeSettings();
    const windowCheck = assertProposalWindowOpenForUser(runtimeCfg, req.user);

    const isScopedUser = [ROLES.STUDENT, ROLES.LECTURER, ROLES.FACULTY_LEADER].includes(req.user.role);
    const targetUnitId = isScopedUser ? req.user.unitId : req.body.unitId || req.user.unitId || null;
    if (!targetUnitId) {
      throw new ApiError(400, 'Tài khoản cần thuộc một Khoa/Đơn vị để gửi đề xuất đề tài NCKH Sinh viên.');
    }

    const unitDoc = await Unit.findById(targetUnitId).select('code name').lean();
    const year = Number(String(req.body.academicYear || '2026-2027').slice(0, 4)) || new Date().getFullYear();
    const code = await suggestNextCodeForModel(StudentProject, {
      prefix: 'SV',
      unitCode: unitDoc?.code || 'VHB',
      year,
    });

    let members = Array.isArray(req.body.members) ? [...req.body.members] : [];
    let supervisors = Array.isArray(req.body.supervisors) ? [...req.body.supervisors] : [];

    if (req.user.role === ROLES.STUDENT && !members.some((m) => m.role === 'chu_nhiem')) {
      members = [
        {
          personId: req.user.personId || null,
          fullName: req.user.fullName || req.user.username,
          role: 'chu_nhiem',
        },
        ...members.filter((m) => m.role !== 'chu_nhiem'),
      ];
    } else if (!members.some((m) => m.role === 'chu_nhiem')) {
      if (members.length > 0) {
        members[0] = { ...members[0], role: 'chu_nhiem' };
      } else {
        throw new ApiError(422, 'Vui lòng chọn ít nhất 01 Sinh viên Chủ nhiệm cho đề xuất đề tài.');
      }
    }

    if (req.user.role === ROLES.LECTURER && supervisors.length === 0) {
      supervisors = [
        {
          personId: req.user.personId || null,
          fullName: req.user.fullName || req.user.username,
          unitName: unitDoc?.name || '',
          role: 'gvhd_1',
        },
      ];
    }

    const created = await studentProjectRepo.create(
      {
        code,
        projectType: req.body.projectType,
        titleVi: req.body.titleVi,
        titleEn: req.body.titleEn,
        field: req.body.field,
        status: 'de_xuat',
        academicYear: req.body.academicYear,
        unitId: targetUnitId,
        members,
        supervisors,
        budget: 0,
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
      module: 'M05',
      targetId: created._id,
      targetCode: created.code,
      summary: `${req.user.fullName} gửi đề xuất đề tài NCKH Sinh viên "${created.titleVi}" (${created.code}) chờ Trưởng khoa sơ duyệt`,
    });

    notifyProposalSubmitted({ projectDoc: created, isStudentProject: true });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã gửi đề xuất đề tài Sinh viên "${created.code}"! Hồ sơ đang chờ Trưởng khoa sơ duyệt.`,
      data: enrichStudentProjectFlags(created.toObject ? created.toObject() : created),
    });
  })
);

router.patch(
  '/:id/faculty-review',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.FACULTY_LEADER),
  validate({ body: stuFacultyReviewSchema }),
  asyncHandler(async (req, res) => {
    const doc = await StudentProject.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đề xuất đề tài sinh viên.');
    assertProposalReviewLifecycleAllowed(doc, 'faculty');
    if (
      req.user.role === ROLES.FACULTY_LEADER &&
      String(doc.unitId || '') !== String(req.user.unitId || '')
    ) {
      throw new ApiError(403, 'Bạn chỉ được phép sơ duyệt đề tài sinh viên thuộc Khoa của mình.');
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
          ? 'Khoa nhất trí thông qua đề xuất NCKH Sinh viên, đề nghị Phòng QLKH&XB xét duyệt kinh phí hỗ trợ.'
          : 'Đề nghị nhóm sinh viên & GVHD chỉnh sửa đề cương theo góp ý của Khoa.'),
    };
    doc.status = isApproved ? 'thuyet_minh' : 'de_xuat';
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'FACULTY_REVIEW_PROPOSAL',
      module: 'M05',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Trưởng khoa ${isApproved ? 'thông qua sơ duyệt' : 'yêu cầu chỉnh sửa'} đề xuất SV ${doc.code}`,
    });

    notifyProposalFacultyReviewed({
      projectDoc: doc,
      isStudentProject: true,
      isApproved,
      reviewerName: req.user.fullName || req.user.username,
      comment: doc.proposalWorkflow?.facultyComment || '',
    });

    sendSuccess(res, {
      message: isApproved
        ? `Đã thông qua sơ duyệt cấp Khoa cho đề tài SV ${doc.code} và chuyển Phòng QLKH&XB!`
        : `Đã gửi yêu cầu chỉnh sửa đề xuất SV ${doc.code}.`,
      data: enrichStudentProjectFlags(doc.toObject()),
    });
  })
);

router.patch(
  '/:id/office-approve',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: stuOfficeApproveSchema }),
  asyncHandler(async (req, res) => {
    const doc = await StudentProject.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài sinh viên.');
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
          ? `Phòng QLKH&XB phê duyệt giao thực hiện đề tài NCKH Sinh viên (Kinh phí hỗ trợ: ${approvedBudget.toLocaleString('vi-VN')} VNĐ).`
          : 'Đề nghị nhóm sinh viên bổ sung thuyết minh chi tiết trước khi phê duyệt.'),
    };

    if (isApproved) {
      doc.status = 'dang_thuc_hien';
      doc.budget = approvedBudget;
      doc.paymentStatus = approvedBudget > 0 ? 'chua_chi' : 'khong_kinh_phi';
      if (!doc.startDate) doc.startDate = new Date();
    } else {
      doc.status = 'de_xuat';
    }
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'OFFICE_APPROVE_PROPOSAL',
      module: 'M05',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Phòng QLKH&XB ${isApproved ? `phê duyệt đề tài SV (${approvedBudget.toLocaleString('vi-VN')} đ)` : 'yêu cầu bổ sung'} ${doc.code}`,
    });

    notifyProposalOfficeApproved({
      projectDoc: doc,
      isStudentProject: true,
      isApproved,
      approvedBudget,
      officialDecisionNo: req.body.officialDecisionNo || '',
      reviewerName: req.user.fullName || 'Phòng Quản lý Khoa học & Xuất bản',
      comment: doc.proposalWorkflow?.officeComment || '',
    });

    sendSuccess(res, {
      message: isApproved
        ? `Phê duyệt chính thức đề tài SV ${doc.code} thành công (Kinh phí: ${approvedBudget.toLocaleString('vi-VN')} VNĐ)!`
        : `Đã chuyển đề tài SV ${doc.code} sang yêu cầu bổ sung.`,
      data: enrichStudentProjectFlags(doc.toObject()),
    });
  })
);

router.post(
  '/:id/toggle-lock',
  requireAuth,
  requireRole(ROLES.ADMIN),
  asyncHandler(async (req, res) => {
    const doc = await StudentProject.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đề tài sinh viên.');
    doc.isUnlockedByAdmin = !doc.isUnlockedByAdmin;
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'TOGGLE_RECORD_LOCK',
      module: 'M05',
      targetId: doc._id,
      targetCode: doc.code,
      summary: `Quản trị viên ${doc.isUnlockedByAdmin ? 'mở khóa điều chỉnh' : 'khóa bảo vệ quyết toán'} đề tài SV ${doc.code}`,
    });

    sendSuccess(res, {
      message: doc.isUnlockedByAdmin
        ? `Đã mở khóa tạm thời cho đề tài SV ${doc.code}.`
        : `Đã khóa bảo vệ quyết toán đề tài SV ${doc.code}.`,
      data: enrichStudentProjectFlags(doc.toObject()),
    });
  })
);

router.get(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const doc = await studentProjectRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      populate: { path: 'unitId', select: 'code name' },
      lean: true,
      user: req.user,
    });
    const withMedia = await attachMediaSummaryToRecords(enrichStudentProjectFlags(doc), 'M05');
    sendSuccess(res, { data: withMedia });
  })
);

router.post(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: studentProjectBodySchema }),
  asyncHandler(async (req, res) => {
    const payload = {
      ...req.body,
      code: req.body.code.toUpperCase(),
      unitId: req.body.unitId || null,
      councilEvaluation: normalizeCouncil(req.body.councilEvaluation),
    };

    const conflicts = detectCouncilMemberConflicts(
      [...(payload.members || []), ...(payload.supervisors || [])],
      payload.councilEvaluation?.members
    );

    if (!payload.budget || Number(payload.budget) <= 0) {
      payload.paymentStatus = 'khong_kinh_phi';
    }
    const created = await studentProjectRepo.create(payload, req.user.sub);

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M05',
      targetId: created._id,
      targetCode: created.code,
      summary: `Thêm mới đề tài NCKH Sinh viên "${created.titleVi}" (${created.code})`,
    });

    sendSuccess(res, {
      statusCode: 201,
      message:
        conflicts.length > 0
          ? `Đã lưu đề tài SV. Cảnh báo xung đột: Phát hiện ${conflicts.length} thành viên hội đồng trùng SV/GVHD.`
          : 'Lưu đề tài NCKH Sinh viên thành công.',
      data: created,
    });
  })
);

router.patch(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: studentProjectBodySchema }),
  asyncHandler(async (req, res) => {
    const { expectedUpdatedAt, ...rest } = req.body;
    const payload = {
      ...rest,
      code: rest.code.toUpperCase(),
      unitId: rest.unitId || null,
      councilEvaluation: normalizeCouncil(rest.councilEvaluation),
    };

    const currentDoc = await studentProjectRepo.findByIdOrFail(req.params.id, { lean: true });
    assertSettlementLockNotViolated(currentDoc, payload, req.user);
    assertValidProjectStatusTransition(currentDoc, payload);
    await assertConversionLockedStatusNotRegressed({
      recordDoc: currentDoc,
      nextStatus: payload.status,
      eligibleStatuses: ['da_nghiem_thu'],
    });
    if (Number(payload.budget || 0) < Number(currentDoc.disbursedAmount || 0)) {
      throw new ApiError(
        400,
        `Không thể giảm Kinh phí hỗ trợ (${Number(payload.budget || 0).toLocaleString('vi-VN')} đ) xuống thấp hơn số tiền đã giải ngân (${Number(currentDoc.disbursedAmount).toLocaleString('vi-VN')} đ).`
      );
    }

    const updated = await studentProjectRepo.updateById(req.params.id, payload, {
      actorId: req.user.sub,
      expectedUpdatedAt,
    });
    await syncLinkedDisbursementsAfterProjectUpdate('M05', updated);
    await syncProjectDisbursementSummary('M05', updated._id);
    const refreshed = await StudentProject.findById(updated._id).lean();

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M05',
      targetId: updated._id,
      targetCode: updated.code,
      summary: `Cập nhật đề tài NCKH Sinh viên "${updated.titleVi}" (${updated.code})`,
      changes: { before: updated.__beforeSnapshot },
    });

    notifyProjectAcceptedWithCertificate({
      previousStatus: currentDoc?.status,
      updatedDoc: refreshed || updated,
      isStudentProject: true,
    });

    sendSuccess(res, {
      message: 'Cập nhật đề tài NCKH Sinh viên thành công.',
      data: enrichStudentProjectFlags(refreshed || updated.toObject?.() || updated),
    });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const existing = await studentProjectRepo.findByIdOrFail(req.params.id);
    await cascadeBeforeProjectSoftDelete({
      refModule: 'M05',
      projectDoc: existing,
      actorId: req.user.sub,
    });
    const deleted = await studentProjectRepo.softDelete(req.params.id, req.user.sub);
    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M05',
      targetId: deleted._id,
      targetCode: deleted.code,
      summary: `Xóa mềm đề tài NCKH Sinh viên "${deleted.titleVi}" (${deleted.code})`,
    });
    sendSuccess(res, { message: 'Đã đánh dấu xóa đề tài NCKH Sinh viên.' });
  })
);

router.post(
  '/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const beforeRestore = await studentProjectRepo.findByIdOrFail(req.params.id, {
      includeDeleted: true,
      lean: true,
    });
    const restored = await studentProjectRepo.restore(req.params.id, req.user.sub);
    await cascadeAfterRecordRestore({
      refModule: 'M05',
      recordId: restored._id,
      previousDeletedAt: beforeRestore?.deletedAt,
      actorId: req.user.sub,
    });
    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M05',
      targetId: restored._id,
      targetCode: restored.code,
      summary: `Khôi phục đề tài NCKH Sinh viên "${restored.titleVi}" (${restored.code})`,
    });
    sendSuccess(res, { message: 'Đã khôi phục đề tài NCKH Sinh viên.', data: restored });
  })
);

export default router;
