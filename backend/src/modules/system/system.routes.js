import { Router } from 'express';
import { z } from 'zod';
import { ensureDbReconnecting, getDbStatus, isDbConnected } from '../../config/db.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { requireAuth, requirePermission, requireRole } from '../../shared/middlewares/auth.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { formatSuggestedCode } from '../../shared/utils/codeGenerator.js';
import { suggestEvaluationGrade } from '../../shared/utils/grading.js';
import { buildRoleScopeFilter, maskListForUser, mergeQueryWithScope } from '../../shared/utils/scopeFilter.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { User } from './user.model.js';
import { AuditLog } from './auditLog.model.js';
import { recordAudit } from './auditLog.service.js';
import {
  buildDashboardCacheKey,
  getDashboardCache,
  invalidateDashboardCache,
  setDashboardCache,
} from './dashboardCache.service.js';
import {
  buildAnnouncementHash,
  getPublicSettingsView,
  getRuntimeSettings,
} from './systemSetting.service.js';
import {
  evaluateProposalWindowStatus,
  findSimilarTopicsAcrossFiveYears,
} from './proposalIntelligence.service.js';
import { verifyPublicRecordByCode } from './verification.service.js';
import {
  buildDeadlineReminderTemplate,
  buildDisbursementReminderTemplate,
  getEmailServiceStatus,
  sendSystemEmail,
} from './email.service.js';
import { Unit } from '../catalogs/unit.model.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { Person } from '../people/person.model.js';
import { Attachment } from '../attachments/attachment.model.js';
import { Project } from '../projects/project.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { Publication } from '../publications/publication.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Event } from '../ip-events/event.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { OfficialDocument } from '../documents/document.model.js';
import { ConversionRule } from '../conversions/conversionRule.model.js';
import { ConversionResult } from '../conversions/conversionResult.model.js';
import { Disbursement } from '../disbursements/disbursement.model.js';

const router = Router();

const MODULES_ROADMAP = [
  { code: 'M01', name: 'Quản trị Hệ thống', description: 'Đăng nhập, tài khoản, phân quyền 5 vai trò, nhật ký & sao lưu', phase: 1, status: 'completed' },
  { code: 'M02', name: 'Danh mục chuẩn', description: 'Đơn vị, lĩnh vực, cấp quản lý, trạng thái, thang xếp loại', phase: 1, status: 'completed' },
  { code: 'M03', name: 'Hồ sơ Nhân sự', description: 'Giảng viên, chuyên gia, sinh viên, lý lịch khoa học & Excel', phase: 1, status: 'completed' },
  { code: 'M04', name: 'Đề tài Giảng viên', description: 'Đề tài & nhiệm vụ KHCN Giảng viên, hợp đồng, đối ứng & gia hạn', phase: 2, status: 'completed' },
  { code: 'M05', name: 'Đề tài Sinh viên', description: 'Đề tài NCKH & khởi nghiệp sinh viên, GVHD & giải thưởng', phase: 2, status: 'completed' },
  { code: 'M06', name: 'Công bố khoa học', description: 'Bài báo tạp chí, kỷ yếu hội thảo, kiểm tra trùng DOI', phase: 2, status: 'completed' },
  { code: 'M07', name: 'Tài liệu giảng dạy', description: 'Giáo trình, bài giảng, học liệu số, sách chuyên khảo/tham khảo', phase: 3, status: 'completed' },
  { code: 'M08', name: 'SHTT & Triển lãm', description: 'Văn bằng sở hữu trí tuệ, triển lãm, hội thảo & sản phẩm trưng bày', phase: 3, status: 'completed' },
  { code: 'M09', name: 'Nhóm nghiên cứu', description: 'Nhóm nghiên cứu tiềm năng, nhóm mạnh, kế hoạch phát triển 3–5 năm', phase: 4, status: 'completed' },
  { code: 'M10', name: 'Quản lý văn bản', description: 'Văn bản quy phạm & điều hành KHCN 4 cấp: Phòng, Trường, Bộ, Nhà nước', phase: 4, status: 'completed' },
  { code: 'M11', name: 'Quy đổi & Báo cáo', description: 'Công thức quy đổi điểm/giờ chuẩn, chốt sổ năm học & báo cáo hành chính', phase: 5, status: 'completed' },
];

// Cache TTL ngắn (10s) tách biệt theo phạm vi quyền (all / unit / self) để không trộn lẫn số liệu giữa các vai trò
const analyticsCacheByScope = new Map();
const ANALYTICS_TTL_MS = 10 * 1000;

function resolveAnalyticsScopeKey(user) {
  if (!user || user.role === ROLES.ADMIN || user.role === ROLES.STAFF) {
    return 'all';
  }
  if (user.role === ROLES.FACULTY_LEADER) {
    return `unit:${user.unitId || 'none'}`;
  }
  return `self:${user.role}:${user.personId || user.sub || 'anon'}`;
}

function parseAcademicYearFilter(rawYear = '') {
  const trimmed = String(rawYear || '').trim();
  if (!trimmed || trimmed === 'ALL') {
    return {
      academicYear: 'ALL',
      academicYearMatch: {},
      publishYearMatch: {},
      eventYearMatch: {},
    };
  }
  const m = trimmed.match(/^(\d{4})/);
  const startYear = m ? Number(m[1]) : null;
  const years = Number.isInteger(startYear) ? [startYear, startYear + 1] : [];
  return {
    academicYear: trimmed,
    academicYearMatch: { academicYear: trimmed },
    publishYearMatch: years.length ? { publishYear: { $in: years } } : {},
    eventYearMatch: years.length ? { eventYear: { $in: years } } : {},
  };
}

function buildModuleScopedMatches(user, yearOption = parseAcademicYearFilter('ALL')) {
  const isStudent = user?.role === ROLES.STUDENT;
  const isDean = user?.role === ROLES.FACULTY_LEADER;
  return {
    personMatch: mergeQueryWithScope(
      {
        deletedAt: null,
        ...(isDean ? { personType: { $in: ['lecturer', 'student'] } } : {}),
      },
      buildRoleScopeFilter(user, { selfPersonCollection: true })
    ),
    projectMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null, ...yearOption.academicYearMatch },
          buildRoleScopeFilter(user, {
            personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
            normalizedNameFields: ['leaderNameNormalized'],
            rawNameFields: ['members.fullName'],
          })
        ),
    studentProjectMatch: mergeQueryWithScope(
      { deletedAt: null, ...yearOption.academicYearMatch },
      buildRoleScopeFilter(user, {
        personIdFields: ['members.personId', 'supervisors.personId'],
        normalizedNameFields: ['leaderNameNormalized'],
        rawNameFields: ['members.fullName', 'supervisors.fullName'],
      })
    ),
    publicationMatch: mergeQueryWithScope(
      { deletedAt: null, ...yearOption.publishYearMatch },
      buildRoleScopeFilter(user, {
        personIdFields: ['authors.personId'],
        normalizedNameFields: ['authorsNormalized'],
        rawNameFields: ['authors.fullName'],
      })
    ),
    materialMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null, ...yearOption.publishYearMatch },
          buildRoleScopeFilter(user, {
            personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
            normalizedNameFields: ['editorNameNormalized'],
            rawNameFields: ['members.fullName'],
          })
        ),
    ipAssetMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null, ...yearOption.publishYearMatch },
          buildRoleScopeFilter(user, {
            personIdFields: ['authors.personId'],
            normalizedNameFields: ['authorsNormalized'],
            rawNameFields: ['authors.fullName'],
          })
        ),
    eventMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null, ...yearOption.eventYearMatch },
          buildRoleScopeFilter(user, {
            personIdFields: ['participants.personId'],
            rawNameFields: ['participants.fullName'],
          })
        ),
    researchGroupMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null },
          buildRoleScopeFilter(user, {
            personIdFields: ['members.personId'],
            normalizedNameFields: ['leaderNameNormalized'],
            rawNameFields: ['members.fullName'],
          })
        ),
    conversionMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null, isLatestBatch: true, ...yearOption.academicYearMatch },
          buildRoleScopeFilter(user, {
            personIdFields: ['personId'],
            normalizedNameFields: ['personNameNormalized'],
          })
        ),
  };
}

router.get('/health', (_req, res) => {
  if (!isDbConnected()) {
    ensureDbReconnecting();
  }
  sendSuccess(res, {
    message: 'API Hệ thống VHB IRIS đang hoạt động',
    data: {
      service: 'vhb-iris-backend',
      systemName: 'VHB IRIS',
      domain: 'vhbiris.io.vn',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      mongodb: getDbStatus(),
    },
  });
});

router.get(
  '/public-config',
  asyncHandler(async (_req, res) => {
    const publicCfg = await getPublicSettingsView();
    sendSuccess(res, { data: publicCfg });
  })
);

// Cổng Xác thực Văn bằng, Giấy chứng nhận & Quyết định Nghiệm thu qua Mã QR Công khai (Không yêu cầu đăng nhập, ẩn dữ liệu nhạy cảm theo NĐ 13/2023/NĐ-CP)
router.get(
  '/public-verify/:code',
  asyncHandler(async (req, res) => {
    const verified = await verifyPublicRecordByCode(req.params.code);
    if (!verified) {
      return res.status(404).json({
        success: false,
        code: 'RECORD_NOT_FOUND',
        message:
          'Không tìm thấy hồ sơ, quyết định hoặc văn bằng KHCN nào khớp với mã tra cứu này trên hệ thống Trường Đại học Victoria Hòa Bình.',
      });
    }
    return sendSuccess(res, {
      message: 'Xác thực hồ sơ KHCN chính thức thành công.',
      data: verified,
    });
  })
);

// Kiểm tra sớm độ tương đồng & cảnh báo trùng lặp tên đề tài đề xuất trong kho dữ liệu 5 năm gần nhất
router.get(
  '/proposals/check-similarity',
  requireAuth,
  asyncHandler(async (req, res) => {
    const title = String(req.query.title || '').trim();
    const excludeCode = String(req.query.excludeCode || '').trim();
    const matches = await findSimilarTopicsAcrossFiveYears({
      title,
      excludeCode,
      limit: 4,
    });
    const runtimeCfg = await getRuntimeSettings();
    return sendSuccess(res, {
      data: {
        matches,
        hasHighSimilarity: matches.some((m) => m.severity === 'high'),
        proposalWindow: evaluateProposalWindowStatus(runtimeCfg),
      },
    });
  })
);

router.get('/modules', (_req, res) => {
  sendSuccess(res, {
    message: 'Danh sách phân hệ phần mềm Quản lý NCKH VHB',
    data: MODULES_ROADMAP,
  });
});

router.get(
  '/dashboard/summary',
  requireAuth,
  asyncHandler(async (req, res) => {
    const yearOption = parseAcademicYearFilter(req.query.academicYear);
    const summaryCacheKey = buildDashboardCacheKey(
      'summary',
      req.user,
      yearOption.academicYear
    );
    if (req.query.refresh !== '1') {
      const cachedSummary = getDashboardCache(summaryCacheKey);
      if (cachedSummary) {
        return sendSuccess(res, { data: cachedSummary });
      }
    }

    const runtimeCfg = await getRuntimeSettings();
    const warningDays = Math.max(3, Number(runtimeCfg.deadlineWarningDays) || 30);
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const in30Days = new Date(startOfToday.getTime() + warningDays * 24 * 60 * 60 * 1000);

    const role = req.user?.role;
    let auditFilter;
    if (role === ROLES.ADMIN) {
      auditFilter = {};
    } else if (role === ROLES.STAFF) {
      auditFilter = { module: { $ne: 'M01' } };
    } else if (role === ROLES.FACULTY_LEADER && req.user?.unitId) {
      const unitUserIds = await User.find({
        deletedAt: null,
        unitId: req.user.unitId,
      }).distinct('_id');
      auditFilter = {
        actorId: { $in: unitUserIds },
        module: { $ne: 'M01' },
      };
    } else {
      auditFilter = { actorId: req.user.sub };
    }

    const projectAlertFilter = mergeQueryWithScope(
      {
        deletedAt: null,
        status: 'dang_thuc_hien',
        endDate: { $ne: null, $lte: in30Days },
      },
      buildRoleScopeFilter(req.user, {
        personIdFields: ['members.personId'],
        normalizedNameFields: ['leaderNameNormalized'],
      })
    );

    const studentProjectAlertFilter = mergeQueryWithScope(
      {
        deletedAt: null,
        status: 'dang_thuc_hien',
        endDate: { $ne: null, $lte: in30Days },
      },
      buildRoleScopeFilter(req.user, {
        personIdFields: ['members.personId', 'supervisors.personId'],
        normalizedNameFields: ['leaderNameNormalized'],
      })
    );

    const materialAlertFilter = mergeQueryWithScope(
      {
        deletedAt: null,
        status: { $in: ['dang_bien_soan', 'cho_nghiem_thu'] },
        endDate: { $ne: null, $lte: in30Days },
      },
      buildRoleScopeFilter(req.user, {
        personIdFields: ['members.personId'],
        normalizedNameFields: ['editorNameNormalized'],
      })
    );

    const disbursementScopeFilter = mergeQueryWithScope(
      {
        deletedAt: null,
        status: { $in: ['cho_duyet', 'da_duyet', 'cho_xac_nhan'] },
      },
      buildRoleScopeFilter(req.user, {
        unitField: 'unitId',
        personIdFields: ['participantPersonIds', 'recipientPersonId'],
        normalizedNameFields: ['recipientNameNormalized'],
      })
    );

    const scoped = buildModuleScopedMatches(req.user, yearOption);
    const attachmentFilter =
      role === ROLES.ADMIN || role === ROLES.STAFF
        ? { deletedAt: null }
        : { deletedAt: null, createdBy: req.user.sub };

    const [
      usersCount,
      unitsCount,
      catalogsCount,
      peopleByType,
      projectsCount,
      studentProjectsCount,
      pubsByType,
      teachingMaterialsCount,
      ipAssetsCount,
      eventsCount,
      researchGroupsCount,
      documentsCount,
      attachmentsCount,
      conversionRulesCount,
      convertedAgg,
      recentLogs,
      dueProjects,
      dueStudentProjects,
      dueMaterials,
      pendingDisbursements,
      actionableProjProposals,
      actionableStuProposals,
      midtermNeedFixProjects,
      currentUserReadDoc,
    ] = await Promise.all([
      role === ROLES.ADMIN ? User.countDocuments({ deletedAt: null }) : Promise.resolve(0),
      Unit.countDocuments({ deletedAt: null, isActive: true }),
      Catalog.countDocuments({ deletedAt: null, isActive: true }),
      Person.aggregate([
        { $match: scoped.personMatch },
        { $group: { _id: '$personType', count: { $sum: 1 } } },
      ]),
      Project.countDocuments(scoped.projectMatch),
      StudentProject.countDocuments(scoped.studentProjectMatch),
      Publication.aggregate([
        { $match: scoped.publicationMatch },
        { $group: { _id: '$publicationType', count: { $sum: 1 } } },
      ]),
      TeachingMaterial.countDocuments(scoped.materialMatch),
      IpAsset.countDocuments(scoped.ipAssetMatch),
      Event.countDocuments(scoped.eventMatch),
      ResearchGroup.countDocuments(scoped.researchGroupMatch),
      OfficialDocument.countDocuments({ deletedAt: null }),
      Attachment.countDocuments(attachmentFilter),
      ConversionRule.countDocuments({ deletedAt: null, isLatest: true, isActive: true }),
      ConversionResult.aggregate([
        { $match: scoped.conversionMatch },
        {
          $group: {
            _id: null,
            totalHours: { $sum: '$convertedHours' },
            totalPoints: { $sum: '$convertedPoints' },
          },
        },
      ]),
      AuditLog.find(auditFilter).sort({ createdAt: -1 }).limit(15).lean(),
      role === ROLES.STUDENT
        ? Promise.resolve([])
        : Project.find(projectAlertFilter)
            .select('code titleVi endDate')
            .sort({ endDate: 1 })
            .limit(10)
            .lean(),
      StudentProject.find(studentProjectAlertFilter)
        .select('code titleVi endDate')
        .sort({ endDate: 1 })
        .limit(10)
        .lean(),
      role === ROLES.STUDENT
        ? Promise.resolve([])
        : TeachingMaterial.find(materialAlertFilter)
            .select('code title endDate')
            .sort({ endDate: 1 })
            .limit(10)
            .lean(),
      Disbursement.find(disbursementScopeFilter)
        .select('requestCode refModule projectCode projectTitle installmentLabel amount status recipientName hasRecipientIssue recipientIssueNote updatedAt')
        .sort({ updatedAt: -1 })
        .limit(15)
        .lean(),
      role === ROLES.STUDENT
        ? Promise.resolve([])
        : Project.find(
            mergeQueryWithScope(
              {
                deletedAt: null,
                status: { $in: ['de_xuat', 'thuyet_minh'] },
                'proposalWorkflow.stage': {
                  $in:
                    role === ROLES.ADMIN || role === ROLES.STAFF
                      ? ['office_review', 'faculty_review']
                      : role === ROLES.FACULTY_LEADER
                        ? ['faculty_review', 'revision_requested']
                        : ['revision_requested', 'faculty_review', 'office_review'],
                },
              },
              buildRoleScopeFilter(req.user, {
                personIdFields: ['members.personId'],
                normalizedNameFields: ['leaderNameNormalized'],
              })
            )
          )
            .select('code titleVi status proposalWorkflow updatedAt')
            .sort({ updatedAt: -1 })
            .limit(10)
            .lean(),
      StudentProject.find(
        mergeQueryWithScope(
          {
            deletedAt: null,
            status: { $in: ['de_xuat', 'thuyet_minh'] },
            'proposalWorkflow.stage': {
              $in:
                role === ROLES.ADMIN || role === ROLES.STAFF
                  ? ['office_review', 'faculty_review']
                  : role === ROLES.FACULTY_LEADER
                    ? ['faculty_review', 'revision_requested']
                    : ['revision_requested', 'faculty_review', 'office_review'],
            },
          },
          buildRoleScopeFilter(req.user, {
            personIdFields: ['members.personId', 'supervisors.personId'],
            normalizedNameFields: ['leaderNameNormalized'],
          })
        )
      )
        .select('code titleVi status proposalWorkflow updatedAt')
        .sort({ updatedAt: -1 })
        .limit(10)
        .lean(),
      role === ROLES.STUDENT
        ? Promise.resolve([])
        : Project.find(
            mergeQueryWithScope(
              {
                deletedAt: null,
                status: { $in: ['dang_thuc_hien', 'tam_dung'] },
                midtermReportStatus: 'can_bo_sung',
              },
              buildRoleScopeFilter(req.user, {
                personIdFields: ['members.personId'],
                normalizedNameFields: ['leaderNameNormalized'],
              })
            )
          )
            .select('code titleVi midtermReportStatus updatedAt')
            .sort({ updatedAt: -1 })
            .limit(6)
            .lean(),
      User.findById(req.user.sub)
        .select('readNotificationKeys dismissedAnnouncementKey')
        .lean(),
    ]);

    const toDeadlineItem = (doc, moduleCode, titleField, path) => {
      const end = new Date(doc.endDate);
      const diffDays = Math.ceil((end.getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000));
      return {
        _id: doc._id,
        code: doc.code,
        title: doc[titleField],
        moduleCode,
        path,
        endDate: doc.endDate,
        daysRemaining: diffDays,
        severity: diffDays < 0 ? 'overdue' : 'due_soon',
      };
    };

    const deadlineAlerts = [
      ...dueProjects.map((d) => toDeadlineItem(d, 'M04', 'titleVi', '/de-tai')),
      ...dueStudentProjects.map((d) => toDeadlineItem(d, 'M05', 'titleVi', '/nckh-sinh-vien')),
      ...dueMaterials.map((d) => toDeadlineItem(d, 'M07', 'title', '/tai-lieu-giang-day')),
    ].sort((a, b) => a.daysRemaining - b.daysRemaining);

    const overdueCount = deadlineAlerts.filter((a) => a.severity === 'overdue').length;
    const dueSoonCount = deadlineAlerts.filter((a) => a.severity === 'due_soon').length;

    const disbursementAlerts = (pendingDisbursements || []).map((d) => ({
      _id: d._id,
      requestCode: d.requestCode,
      projectCode: d.projectCode,
      projectTitle: d.projectTitle,
      installmentLabel: d.installmentLabel,
      amount: d.amount,
      status: d.status,
      recipientName: d.recipientName,
      hasRecipientIssue: Boolean(d.hasRecipientIssue),
      recipientIssueNote: d.recipientIssueNote || '',
      updatedAt: d.updatedAt,
      refModule: d.refModule,
      path:
        d.refModule === 'M05'
          ? '/nckh-sinh-vien?type=disbursements'
          : '/de-tai?cat=disbursements',
    }));
    const pendingDisbursementApprovalCount = disbursementAlerts.filter(
      (d) => d.status === 'cho_duyet' || d.status === 'da_duyet'
    ).length;
    const pendingDisbursementConfirmCount = disbursementAlerts.filter(
      (d) => d.status === 'cho_xac_nhan'
    ).length;

    // Xây dựng Trung tâm Thông báo & Cảnh báo Chống Bỏ Sót (Unified Multi-Channel Notification Center)
    const readKeySet = new Set(currentUserReadDoc?.readNotificationKeys || []);
    const announcementKey = buildAnnouncementHash(runtimeCfg);
    const activeAnnouncement =
      runtimeCfg.announcementEnabled && runtimeCfg.announcementMessage
        ? {
            key: announcementKey,
            title: runtimeCfg.announcementTitle || 'Thông báo từ Phòng QLKH & Xuất bản',
            message: runtimeCfg.announcementMessage,
            variant: runtimeCfg.announcementVariant || 'info',
            isDismissed:
              Boolean(announcementKey) &&
              currentUserReadDoc?.dismissedAnnouncementKey === announcementKey,
          }
        : null;

    const unifiedNotifications = [];

    // 1. Nhóm Cảnh báo Giải ngân & Đối soát 2 phía
    for (const d of disbursementAlerts) {
      const isWaitingConfirm = d.status === 'cho_xac_nhan';
      const hasIssue = Boolean(d.hasRecipientIssue);
      const alertKey = `disb:${d._id}:${d.status}:${hasIssue ? 'issue' : 'ok'}`;
      const needsCurrentUserAction =
        (hasIssue && (role === ROLES.ADMIN || role === ROLES.STAFF)) ||
        (isWaitingConfirm && (role === ROLES.LECTURER || role === ROLES.STUDENT)) ||
        (!isWaitingConfirm && (role === ROLES.ADMIN || role === ROLES.STAFF));

      unifiedNotifications.push({
        alertKey,
        category: 'disbursement',
        severity: hasIssue ? 'critical' : needsCurrentUserAction ? 'action' : 'warning',
        code: d.projectCode,
        subCode: d.requestCode,
        title: `${d.installmentLabel} · ${Number(d.amount || 0).toLocaleString('vi-VN')} VNĐ`,
        subtitle: hasIssue
          ? `Phản hồi sai lệch từ ${d.recipientName}: "${d.recipientIssueNote || 'Cần kiểm tra lại số tiền'}"`
          : isWaitingConfirm
            ? `Đã phát hành lệnh chi · Chờ ${d.recipientName} xác nhận thực nhận (Phía 2)`
            : `Người thụ hưởng: ${d.recipientName} · Đang chờ Phòng QLKH&XB duyệt / chi`,
        badgeText: hasIssue
          ? 'Sai lệch cần xử lý'
          : isWaitingConfirm
            ? 'Chờ xác nhận nhận tiền'
            : d.status === 'da_duyet'
              ? 'Đã duyệt – Chờ chi'
              : 'Đơn mới chờ duyệt',
        actionLabel: isWaitingConfirm
          ? role === ROLES.LECTURER || role === ROLES.STUDENT
            ? 'Xác nhận nhận tiền ngay'
            : 'Theo dõi xác nhận'
          : 'Mở duyệt chi phí',
        path: d.path,
        timestamp: d.updatedAt || now,
        isRead: readKeySet.has(alertKey),
        needsAction: needsCurrentUserAction,
      });
    }

    // 2. Nhóm Cảnh báo Luồng Xét duyệt Thuyết minh Đề xuất 3 cấp (GV & SV)
    const allProposals = [
      ...(actionableProjProposals || []).map((p) => ({
        ...p,
        isStu: false,
        basePath: `/de-tai?proposalStage=${p.proposalWorkflow?.stage || ''}`,
      })),
      ...(actionableStuProposals || []).map((p) => ({
        ...p,
        isStu: true,
        basePath: `/nckh-sinh-vien?proposalStage=${p.proposalWorkflow?.stage || ''}`,
      })),
    ];

    for (const pr of allProposals) {
      const stage = pr.proposalWorkflow?.stage || 'faculty_review';
      const alertKey = `prop:${pr._id}:${stage}`;
      const isRevision = stage === 'revision_requested';
      const isFacultyStep = stage === 'faculty_review';
      const isOfficeStep = stage === 'office_review';

      const needsMyReview =
        (isRevision && (role === ROLES.LECTURER || role === ROLES.STUDENT)) ||
        (isFacultyStep && role === ROLES.FACULTY_LEADER) ||
        (isOfficeStep && (role === ROLES.ADMIN || role === ROLES.STAFF));

      if (!needsMyReview && (role === ROLES.ADMIN || role === ROLES.STAFF) && isFacultyStep) {
        // Chuyên viên chỉ cần ưu tiên các hồ sơ đã lên bước office_review
        continue;
      }

      unifiedNotifications.push({
        alertKey,
        category: 'proposal',
        severity: isRevision ? 'critical' : needsMyReview ? 'action' : 'info',
        code: pr.code,
        title: pr.titleVi,
        subtitle: isRevision
          ? `Yêu cầu chỉnh sửa thuyết minh: "${pr.proposalWorkflow?.facultyComment || pr.proposalWorkflow?.officeComment || 'Vui lòng bổ sung theo góp ý hội đồng'}"`
          : isFacultyStep
            ? `Đề xuất ${pr.isStu ? 'Sinh viên' : 'Giảng viên'} mới gửi từ ${pr.proposalWorkflow?.submittedByName || 'Chủ nhiệm'} · Chờ Trưởng khoa sơ duyệt`
            : `Đã được Khoa thông qua · Chờ Phòng QLKH&XB phê duyệt Quyết định & Kinh phí`,
        badgeText: isRevision
          ? 'Cần chỉnh sửa thuyết minh'
          : isFacultyStep
            ? 'Chờ Khoa sơ duyệt'
            : 'Chờ Trường phê duyệt',
        actionLabel: isRevision
          ? 'Cập nhật thuyết minh'
          : isFacultyStep
            ? 'Sơ duyệt cấp Khoa'
            : 'Phê duyệt cấp Trường',
        path: pr.basePath,
        timestamp: pr.updatedAt || pr.proposalWorkflow?.submittedAt || now,
        isRead: readKeySet.has(alertKey),
        needsAction: needsMyReview,
      });
    }

    // 3. Nhóm Cảnh báo Hạn Nghiệm thu (Quá hạn & Sắp đến hạn theo ngưỡng cấu hình động) + Báo cáo Giữa kỳ
    for (const al of deadlineAlerts) {
      const isOverdue = al.severity === 'overdue';
      const alertKey = `dl:${al.moduleCode}:${al._id}:${al.severity}`;
      unifiedNotifications.push({
        alertKey,
        category: 'deadline',
        severity: isOverdue ? 'critical' : 'warning',
        code: al.code,
        title: al.title,
        subtitle: `Hạn hoàn thành nghiệm thu: ${new Date(al.endDate).toLocaleDateString('vi-VN')} (Ngưỡng cảnh báo sớm ${warningDays} ngày)`,
        badgeText: isOverdue
          ? `Quá hạn ${Math.abs(al.daysRemaining)} ngày`
          : al.daysRemaining === 0
            ? 'Đến hạn hôm nay'
            : `Còn ${al.daysRemaining} ngày`,
        actionLabel: isOverdue ? 'Xử lý nghiệm thu / Gia hạn' : 'Kiểm tra tiến độ',
        path: al.path,
        timestamp: al.endDate,
        isRead: readKeySet.has(alertKey),
        needsAction: isOverdue || al.daysRemaining <= 7,
      });
    }

    for (const mp of midtermNeedFixProjects || []) {
      const alertKey = `midterm:${mp._id}:can_bo_sung`;
      unifiedNotifications.push({
        alertKey,
        category: 'deadline',
        severity: 'warning',
        code: mp.code,
        title: mp.titleVi,
        subtitle: 'Báo cáo kiểm tra giữa kỳ đề tài Giảng viên đang ở trạng thái "Cần bổ sung hồ sơ".',
        badgeText: 'Giữa kỳ cần bổ sung',
        actionLabel: 'Bổ sung báo cáo giữa kỳ',
        path: `/de-tai?q=${encodeURIComponent(mp.code)}`,
        timestamp: mp.updatedAt || now,
        isRead: readKeySet.has(alertKey),
        needsAction: true,
      });
    }

    const severityRank = { critical: 1, action: 2, warning: 3, info: 4 };
    unifiedNotifications.sort((a, b) => {
      if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
      const rDiff = (severityRank[a.severity] || 9) - (severityRank[b.severity] || 9);
      if (rDiff !== 0) return rDiff;
      return new Date(b.timestamp || 0) - new Date(a.timestamp || 0);
    });

    const unreadNotificationsCount = unifiedNotifications.filter((n) => !n.isRead).length;
    const unreadUrgentCount = unifiedNotifications.filter(
      (n) => !n.isRead && (n.severity === 'critical' || n.severity === 'action')
    ).length;
    const criticalAlertsCount = unifiedNotifications.filter(
      (n) => n.severity === 'critical'
    ).length;

    const personMap = new Map(peopleByType.map((r) => [r._id, r.count]));
    const lecturersCount = personMap.get('lecturer') || 0;
    const expertsCount = personMap.get('expert') || 0;
    const studentsCount = personMap.get('student') || 0;

    const pubMap = new Map(pubsByType.map((r) => [r._id, r.count]));
    const journalsCount = pubMap.get('journal') || 0;
    const proceedingsCount = pubMap.get('proceeding') || 0;

    const summaryPayload = {
      academicYear: yearOption.academicYear,
      counts: {
        users: usersCount,
        units: unitsCount,
        catalogs: catalogsCount,
        lecturers: lecturersCount,
        experts: expertsCount,
        students: studentsCount,
        peopleTotal: lecturersCount + expertsCount + studentsCount,
        projects: projectsCount,
        studentProjects: studentProjectsCount,
        journals: journalsCount,
        proceedings: proceedingsCount,
        publicationsTotal: journalsCount + proceedingsCount,
        teachingMaterials: teachingMaterialsCount,
        ipAssets: ipAssetsCount,
        events: eventsCount,
        ipEventsTotal: ipAssetsCount + eventsCount,
        researchGroups: researchGroupsCount,
        documents: documentsCount,
        attachments: attachmentsCount,
        conversionRules: conversionRulesCount,
        convertedHoursTotal: Math.round((convertedAgg?.[0]?.totalHours || 0) * 100) / 100,
        convertedPointsTotal: Math.round((convertedAgg?.[0]?.totalPoints || 0) * 100) / 100,
        overdueCount,
        dueSoonCount,
        pendingDisbursementApprovalCount,
        pendingDisbursementConfirmCount,
        proposalActionCount: unifiedNotifications.filter(
          (n) => n.category === 'proposal' && n.needsAction
        ).length,
        unreadNotificationsCount,
        unreadUrgentCount,
      },
      deadlineAlerts,
      disbursementAlerts,
      notificationCenter: {
        items: unifiedNotifications,
        totalCount: unifiedNotifications.length,
        unreadCount: unreadNotificationsCount,
        unreadUrgentCount,
        criticalCount: criticalAlertsCount,
        deadlineWarningDays: warningDays,
        announcement: activeAnnouncement,
      },
      proposalWindow: evaluateProposalWindowStatus(runtimeCfg, now),
      systemBanner: {
        maintenanceMode: Boolean(runtimeCfg.maintenanceMode),
        maintenanceMessage: runtimeCfg.maintenanceMessage || '',
        announcement: activeAnnouncement,
      },
      recentLogs,
    };

    setDashboardCache(summaryCacheKey, summaryPayload);
    sendSuccess(res, { data: summaryPayload });
  })
);

const markNotificationsSchema = z.object({
  keys: z.array(z.string().trim().min(1)).max(300).optional().default([]),
  markUnreadKeys: z.array(z.string().trim().min(1)).max(100).optional().default([]),
  dismissAnnouncementKey: z.string().trim().max(120).optional().default(''),
});

router.post(
  '/notifications/mark-read',
  requireAuth,
  validate({ body: markNotificationsSchema }),
  asyncHandler(async (req, res) => {
    const { keys, markUnreadKeys, dismissAnnouncementKey } = req.body;
    const user = await User.findById(req.user.sub).select(
      'readNotificationKeys dismissedAnnouncementKey'
    );
    if (!user) {
      return sendSuccess(res, { message: 'Đã đồng bộ trạng thái thông báo.' });
    }

    const nextSet = new Set(user.readNotificationKeys || []);
    for (const k of keys) {
      if (k) nextSet.add(k);
    }
    for (const uk of markUnreadKeys) {
      if (uk) nextSet.delete(uk);
    }
    // Giữ tối đa 300 khóa thông báo gần nhất trên mỗi tài khoản để nhẹ document
    const trimmed = [...nextSet].slice(-300);
    const updateDoc = { readNotificationKeys: trimmed };
    if (dismissAnnouncementKey) {
      updateDoc.dismissedAnnouncementKey = dismissAnnouncementKey;
    }

    await User.updateOne({ _id: req.user.sub }, { $set: updateDoc });
    invalidateDashboardCache();

    sendSuccess(res, {
      message: 'Đã cập nhật trạng thái đọc thông báo.',
      data: {
        readCount: trimmed.length,
        dismissedAnnouncementKey:
          dismissAnnouncementKey || user.dismissedAnnouncementKey || '',
      },
    });
  })
);

const toMap = (rows = []) => {
  const map = new Map();
  for (const row of rows) {
    const key = row._id !== null && row._id !== undefined ? String(row._id) : 'UNASSIGNED';
    map.set(key, row.count || 0);
  }
  return map;
};

const sumValues = (rows = []) => rows.reduce((acc, r) => acc + (r.count || 0), 0);

/**
 * Pipeline $facet gom nhóm trực tiếp bên trong MongoDB C++ Engine (O(1) bộ nhớ Node.js ngay cả khi >500.000 hồ sơ).
 */
const buildAcademicYearFacet = (matchFilter = { deletedAt: null }) => [
  { $match: matchFilter },
  {
    $facet: {
      byUnit: [{ $group: { _id: '$unitId', count: { $sum: 1 } } }],
      byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
      byYear: [
        {
          $group: {
            _id: { $substrBytes: [{ $ifNull: ['$academicYear', ''] }, 0, 4] },
            count: { $sum: 1 },
          },
        },
      ],
      byYearAndUnit: [
        {
          $group: {
            _id: {
              year: { $substrBytes: [{ $ifNull: ['$academicYear', ''] }, 0, 4] },
              unitId: '$unitId',
            },
            count: { $sum: 1 },
          },
        },
      ],
    },
  },
];

const buildPublishYearFacet = (extraGroupField = 'status', matchFilter = { deletedAt: null }) => [
  { $match: matchFilter },
  {
    $facet: {
      byUnit: [{ $group: { _id: '$unitId', count: { $sum: 1 } } }],
      byGroup: [{ $group: { _id: `$${extraGroupField}`, count: { $sum: 1 } } }],
      byYear: [{ $group: { _id: '$publishYear', count: { $sum: 1 } } }],
      byYearAndUnit: [
        {
          $group: {
            _id: {
              year: { $toString: { $ifNull: ['$publishYear', 0] } },
              unitId: '$unitId',
            },
            count: { $sum: 1 },
          },
        },
      ],
    },
  },
];

function resolveQuotaFromCatalogs(degreeStr = '', quotaMap = new Map()) {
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
}

router.get(
  '/dashboard/analytics',
  requireAuth,
  asyncHandler(async (req, res) => {
    const now = Date.now();
    const yearOption = parseAcademicYearFilter(req.query.academicYear);
    const scopeKey = `${resolveAnalyticsScopeKey(req.user)}:${yearOption.academicYear}`;
    const cachedEntry = analyticsCacheByScope.get(scopeKey);
    if (req.query.refresh !== '1' && cachedEntry && cachedEntry.expiresAt > now) {
      return sendSuccess(res, { data: cachedEntry.payload });
    }

    const scoped = buildModuleScopedMatches(req.user, yearOption);
    // Riêng biểu đồ xu hướng 5 năm & đối sánh 5 Khoa luôn lấy toàn bộ 5 năm trong phạm vi quyền
    const allYearsScoped = buildModuleScopedMatches(req.user, parseAcademicYearFilter('ALL'));
    const unitQuery =
      req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
        ? { _id: req.user.unitId, deletedAt: null }
        : { deletedAt: null, isActive: true };

    const isManagerScope = [ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER].includes(req.user?.role);
    const quotaTargetYear =
      yearOption.academicYear !== 'ALL' ? yearOption.academicYear : '2026-2027';

    const lecturerMatchForQuota = isManagerScope
      ? {
          deletedAt: null,
          personType: 'lecturer',
          isInternal: { $ne: false },
          ...(req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
            ? { unitId: req.user.unitId }
            : {}),
        }
      : { _id: null };

    const [
      units,
      [projFacet],
      [stuProjFacet],
      [pubFacet],
      [tmFacet],
      [ipFacet],
      [allProjFacet],
      [allStuProjFacet],
      [allPubFacet],
      [allTmFacet],
      [allIpFacet],
      eventsCount,
      researchGroupsCount,
      peopleByType,
      studentMajorRows,
      quotaCatalogs,
      activeLecturers,
      lecturerConversionAgg,
    ] = await Promise.all([
      Unit.find(unitQuery).sort({ code: 1 }).select('_id code name').lean(),
      Project.aggregate(buildAcademicYearFacet(scoped.projectMatch)),
      StudentProject.aggregate(buildAcademicYearFacet(scoped.studentProjectMatch)),
      Publication.aggregate(buildPublishYearFacet('publicationType', scoped.publicationMatch)),
      TeachingMaterial.aggregate(buildPublishYearFacet('status', scoped.materialMatch)),
      IpAsset.aggregate(buildPublishYearFacet('status', scoped.ipAssetMatch)),
      Project.aggregate(buildAcademicYearFacet(allYearsScoped.projectMatch)),
      StudentProject.aggregate(buildAcademicYearFacet(allYearsScoped.studentProjectMatch)),
      Publication.aggregate(buildPublishYearFacet('publicationType', allYearsScoped.publicationMatch)),
      TeachingMaterial.aggregate(buildPublishYearFacet('status', allYearsScoped.materialMatch)),
      IpAsset.aggregate(buildPublishYearFacet('status', allYearsScoped.ipAssetMatch)),
      Event.countDocuments(scoped.eventMatch),
      ResearchGroup.countDocuments(scoped.researchGroupMatch),
      Person.aggregate([
        { $match: scoped.personMatch },
        { $group: { _id: '$personType', count: { $sum: 1 } } },
      ]),
      Person.aggregate([
        {
          $match: {
            ...scoped.personMatch,
            personType: 'student',
            major: { $nin: [null, ''] },
          },
        },
        {
          $group: {
            _id: { major: '$major', unitId: '$unitId' },
            studentCount: { $sum: 1 },
          },
        },
        { $sort: { studentCount: -1 } },
        { $limit: 22 },
      ]),
      isManagerScope
        ? Catalog.find({ type: 'dinh_muc_gio', deletedAt: null, isActive: true })
            .select('name nameNormalized numericValue')
            .lean()
        : Promise.resolve([]),
      isManagerScope
        ? Person.find(lecturerMatchForQuota)
            .select('_id code fullName fullNameNormalized academicDegree email unitId')
            .lean()
        : Promise.resolve([]),
      isManagerScope
        ? ConversionResult.aggregate([
            {
              $match: {
                deletedAt: null,
                isLatestBatch: true,
                academicYear: quotaTargetYear,
                ...(req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
                  ? { unitId: req.user.unitId }
                  : {}),
              },
            },
            {
              $group: {
                _id: {
                  personId: '$personId',
                  personNameNormalized: '$personNameNormalized',
                },
                totalHours: { $sum: '$convertedHours' },
                totalPoints: { $sum: '$convertedPoints' },
                productCount: { $sum: 1 },
              },
            },
          ])
        : Promise.resolve([]),
    ]);

    const projUnitMap = toMap(projFacet?.byUnit);
    const stuProjUnitMap = toMap(stuProjFacet?.byUnit);
    const pubUnitMap = toMap(pubFacet?.byUnit);
    const tmUnitMap = toMap(tmFacet?.byUnit);
    const ipUnitMap = toMap(ipFacet?.byUnit);

    const byUnit = units.map((u) => {
      const id = String(u._id);
      const p = projUnitMap.get(id) || 0;
      const sp = stuProjUnitMap.get(id) || 0;
      const pub = pubUnitMap.get(id) || 0;
      const tm = tmUnitMap.get(id) || 0;
      const ip = ipUnitMap.get(id) || 0;
      return {
        unitCode: u.code,
        unitName: u.name,
        projects: p + sp,
        facultyProjects: p,
        studentProjects: sp,
        publications: pub,
        teachingMaterials: tm,
        ipAssets: ip,
        total: p + sp + pub + tm + ip,
      };
    });

    const unassignedTotal =
      (projUnitMap.get('UNASSIGNED') || 0) +
      (stuProjUnitMap.get('UNASSIGNED') || 0) +
      (pubUnitMap.get('UNASSIGNED') || 0) +
      (tmUnitMap.get('UNASSIGNED') || 0) +
      (ipUnitMap.get('UNASSIGNED') || 0);

    if (unassignedTotal > 0) {
      const p = projUnitMap.get('UNASSIGNED') || 0;
      const sp = stuProjUnitMap.get('UNASSIGNED') || 0;
      byUnit.push({
        unitCode: 'CHUNG',
        unitName: 'Cấp Trường / Liên đơn vị',
        projects: p + sp,
        facultyProjects: p,
        studentProjects: sp,
        publications: pubUnitMap.get('UNASSIGNED') || 0,
        teachingMaterials: tmUnitMap.get('UNASSIGNED') || 0,
        ipAssets: ipUnitMap.get('UNASSIGNED') || 0,
        total: unassignedTotal,
      });
    }

    const projectsTotal = sumValues(projFacet?.byUnit);
    const studentProjectsTotal = sumValues(stuProjFacet?.byUnit);
    const pubTypeMap = toMap(pubFacet?.byGroup);
    const journalsCount = pubTypeMap.get('journal') || 0;
    const proceedingsCount = pubTypeMap.get('proceeding') || 0;
    const teachingMaterialsTotal = sumValues(tmFacet?.byUnit);
    const ipAssetsTotal = sumValues(ipFacet?.byUnit);

    const portfolioComposition = [
      { key: 'projects', name: 'Đề tài KHCN', value: projectsTotal, color: '#3447A5' },
      { key: 'studentProjects', name: 'NCKH Sinh viên', value: studentProjectsTotal, color: '#2563EB' },
      { key: 'journals', name: 'Bài báo Tạp chí', value: journalsCount, color: '#0D9488' },
      { key: 'proceedings', name: 'Kỷ yếu Hội thảo', value: proceedingsCount, color: '#0891B2' },
      { key: 'teachingMaterials', name: 'Giáo trình & Sách', value: teachingMaterialsTotal, color: '#7C3AED' },
      { key: 'ipEvents', name: 'SHTT & Triển lãm', value: ipAssetsTotal + eventsCount, color: '#D97706' },
      { key: 'researchGroups', name: 'Nhóm Nghiên cứu', value: researchGroupsCount, color: '#6366F1' },
    ];

    let completed = 0;
    let inProgress = 0;
    let proposed = 0;
    let other = 0;

    for (const row of [...(projFacet?.byStatus || []), ...(stuProjFacet?.byStatus || [])]) {
      const c = row.count || 0;
      if (row._id === 'da_nghiem_thu') completed += c;
      else if (row._id === 'dang_thuc_hien') inProgress += c;
      else if (row._id === 'de_xuat' || row._id === 'thuyet_minh') proposed += c;
      else other += c;
    }

    for (const row of tmFacet?.byGroup || []) {
      const c = row.count || 0;
      if (row._id === 'da_nghiem_thu' || row._id === 'da_xuat_ban') completed += c;
      else if (row._id === 'dang_bien_soan' || row._id === 'cho_nghiem_thu') inProgress += c;
      else other += c;
    }

    for (const row of ipFacet?.byGroup || []) {
      const c = row.count || 0;
      if (row._id === 'da_cap_bang') completed += c;
      else if (row._id === 'chap_nhan_hop_le' || row._id === 'tham_dinh_noi_dung') inProgress += c;
      else if (row._id === 'da_nop_don') proposed += c;
      else other += c;
    }

    const statusTotalTrackable = completed + inProgress + proposed + other;
    const statusBreakdown = [
      {
        key: 'completed',
        name: 'Đã nghiệm thu / Xuất bản / Cấp bằng',
        shortName: 'Hoàn thành',
        value: completed,
        color: '#059669',
      },
      {
        key: 'inProgress',
        name: 'Đang thực hiện / Biên soạn / Thẩm định',
        shortName: 'Đang triển khai',
        value: inProgress,
        color: '#3447A5',
      },
      {
        key: 'proposed',
        name: 'Đề xuất / Thuyết minh / Đã nộp đơn',
        shortName: 'Đề xuất & Xét duyệt',
        value: proposed,
        color: '#D97706',
      },
      {
        key: 'other',
        name: 'Tạm dừng / Hủy bỏ',
        shortName: 'Tạm dừng',
        value: other,
        color: '#94A3B8',
      },
    ];

    const currentYear = new Date().getFullYear();
    const projYearMap = toMap(allProjFacet?.byYear);
    const stuYearMap = toMap(allStuProjFacet?.byYear);
    const pubYearMap = toMap(allPubFacet?.byYear);
    const tmYearMap = toMap(allTmFacet?.byYear);
    const ipYearMap = toMap(allIpFacet?.byYear);

    const yearSet = new Set([currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear]);
    for (const m of [projYearMap, stuYearMap, pubYearMap, tmYearMap, ipYearMap]) {
      for (const k of m.keys()) {
        const y = Number(k);
        if (Number.isInteger(y) && y >= 2020 && y <= 2100) yearSet.add(y);
      }
    }

    const sortedYears = Array.from(yearSet)
      .sort((a, b) => a - b)
      .slice(-6);

    const yearlyTrend = sortedYears.map((yr) => {
      const key = String(yr);
      const pCount = (projYearMap.get(key) || 0) + (stuYearMap.get(key) || 0);
      const pubCount = pubYearMap.get(key) || 0;
      const tmCount = (tmYearMap.get(key) || 0) + (ipYearMap.get(key) || 0);
      return {
        year: key,
        academicYearLabel: `${yr}-${yr + 1}`,
        projects: pCount,
        publications: pubCount,
        materialsAndIp: tmCount,
        total: pCount + pubCount + tmCount,
      };
    });

    // Đối sánh tăng trưởng 5 năm giữa các Khoa / Đơn vị trực tiếp từ kết quả $facet byYearAndUnit
    const unitByIdMap = new Map(units.map((u) => [String(u._id), u]));
    const yearUnitTotals = new Map();
    const accumulateYearUnit = (rows = []) => {
      for (const r of rows) {
        const yr = String(r?._id?.year || '');
        const uDoc = r?._id?.unitId ? unitByIdMap.get(String(r._id.unitId)) : null;
        if (!yr || !uDoc) continue;
        const cellKey = `${yr}:${uDoc.code}`;
        yearUnitTotals.set(cellKey, (yearUnitTotals.get(cellKey) || 0) + (r.count || 0));
      }
    };
    accumulateYearUnit(allProjFacet?.byYearAndUnit);
    accumulateYearUnit(allStuProjFacet?.byYearAndUnit);
    accumulateYearUnit(allPubFacet?.byYearAndUnit);
    accumulateYearUnit(allTmFacet?.byYearAndUnit);
    accumulateYearUnit(allIpFacet?.byYearAndUnit);

    const facultyUnits = units.filter((u) => u.code !== 'QLKH' && u.code !== 'BGH');
    const comparisonUnits = (facultyUnits.length > 0 ? facultyUnits : units).map((u) => ({
      code: u.code,
      name: u.name,
    }));

    const facultyFiveYearGrowth = sortedYears.map((yr) => {
      const key = String(yr);
      const row = {
        year: key,
        academicYear: `${yr}-${yr + 1}`,
        total: 0,
      };
      for (const fu of comparisonUnits) {
        const val = yearUnitTotals.get(`${key}:${fu.code}`) || 0;
        row[fu.code] = val;
        row.total += val;
      }
      return row;
    });

    // Thống kê phân bổ 22 Ngành đào tạo từ 1.364 sinh viên (MongoDB $group)
    const majorDistribution = (studentMajorRows || []).map((r) => {
      const uDoc = r?._id?.unitId ? unitByIdMap.get(String(r._id.unitId)) : null;
      return {
        major: r._id.major,
        unitCode: uDoc?.code || 'VHB',
        unitName: uDoc?.name || 'ĐH Victoria Hòa Bình',
        studentCount: r.studentCount || 0,
      };
    });

    // Cảnh báo sớm danh sách Giảng viên chưa đủ định mức giờ NCKH năm học
    const quotaMap = new Map();
    for (const q of quotaCatalogs || []) {
      if (typeof q.numericValue === 'number' && q.numericValue >= 0) {
        quotaMap.set(q.nameNormalized || normalizeVietnamese(q.name), q.numericValue);
      }
    }
    const hoursByPersonId = new Map();
    const hoursByPersonName = new Map();
    for (const c of lecturerConversionAgg || []) {
      const pid = c?._id?.personId ? String(c._id.personId) : '';
      const pname = c?._id?.personNameNormalized || '';
      const summaryEntry = {
        totalHours: Math.round((c.totalHours || 0) * 100) / 100,
        totalPoints: Math.round((c.totalPoints || 0) * 100) / 100,
        productCount: c.productCount || 0,
      };
      if (pid) hoursByPersonId.set(pid, summaryEntry);
      if (pname) hoursByPersonName.set(pname, summaryEntry);
    }

    const lecturerQuotaWarnings = [];
    for (const lec of activeLecturers || []) {
      const quotaHours = resolveQuotaFromCatalogs(lec.academicDegree || '', quotaMap);
      const achieved =
        hoursByPersonId.get(String(lec._id)) ||
        hoursByPersonName.get(lec.fullNameNormalized || normalizeVietnamese(lec.fullName)) || {
          totalHours: 0,
          totalPoints: 0,
          productCount: 0,
        };
      if (achieved.totalHours < quotaHours) {
        const uDoc = lec.unitId ? unitByIdMap.get(String(lec.unitId)) : null;
        const deficitHours = Math.round((quotaHours - achieved.totalHours) * 100) / 100;
        const completionPct =
          quotaHours > 0 ? Math.min(99, Math.round((achieved.totalHours / quotaHours) * 100)) : 0;
        lecturerQuotaWarnings.push({
          personId: lec._id,
          code: lec.code,
          fullName: lec.fullName,
          academicDegree: lec.academicDegree || 'Giảng viên',
          email: lec.email || '',
          unitCode: uDoc?.code || 'VHB',
          unitName: uDoc?.name || 'Chưa gắn đơn vị',
          achievedHours: achieved.totalHours,
          quotaHours,
          deficitHours,
          completionPct,
          productCount: achieved.productCount,
          academicYear: quotaTargetYear,
        });
      }
    }
    lecturerQuotaWarnings.sort(
      (a, b) => b.deficitHours - a.deficitHours || a.completionPct - b.completionPct
    );

    const personMap = toMap(peopleByType);
    const peopleDistribution = [
      { key: 'lecturer', name: 'Giảng viên', value: personMap.get('lecturer') || 0, color: '#3447A5' },
      { key: 'expert', name: 'Chuyên gia', value: personMap.get('expert') || 0, color: '#0D9488' },
      { key: 'student', name: 'Sinh viên NCKH', value: personMap.get('student') || 0, color: '#2563EB' },
    ];

    const payload = {
      academicYear: yearOption.academicYear,
      quotaTargetYear,
      byUnit,
      comparisonUnits,
      facultyFiveYearGrowth,
      majorDistribution,
      lecturerQuotaWarnings,
      portfolioComposition,
      statusBreakdown,
      statusTotalTrackable,
      yearlyTrend,
      peopleDistribution,
    };

    if (analyticsCacheByScope.size > 120) {
      analyticsCacheByScope.clear();
    }
    analyticsCacheByScope.set(scopeKey, { expiresAt: now + ANALYTICS_TTL_MS, payload });
    return sendSuccess(res, { data: payload });
  })
);

const suggestCodeQuerySchema = z.object({
  moduleCode: z.string().optional().default('M04'),
  unitCode: z.string().optional().default(''),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  sequence: z.coerce.number().int().min(1).optional().default(1),
});

router.get('/codes/suggest', validate({ query: suggestCodeQuerySchema }), (req, res) => {
  const code = formatSuggestedCode(req.query);
  sendSuccess(res, {
    message: 'Gợi ý mã hồ sơ thành công',
    data: { code },
  });
});

const gradeQuerySchema = z.object({
  score: z.coerce.number().min(0).max(100),
  category: z.enum(['project', 'teaching_material']).optional().default('project'),
});

router.get('/grading/suggest', validate({ query: gradeQuerySchema }), (req, res) => {
  const grade = suggestEvaluationGrade(req.query.score, req.query.category);
  sendSuccess(res, {
    message: 'Gợi ý xếp loại hội đồng thành công',
    data: grade,
  });
});

/**
 * API Tổng hợp Báo cáo Hành chính chuẩn Nghị định 30/2020/NĐ-CP để trình Ban Giám hiệu / Cấp trên (Word .doc & PDF A4).
 * Hỗ trợ báo cáo Tổng hợp toàn trường / theo Đơn vị (scope='executive') hoặc Báo cáo chuyên đề từng phân hệ (M03–M11).
 */
router.get(
  '/official-report',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const scope = String(req.query.scope || 'executive').trim();
    const academicYear = String(req.query.academicYear || '2026-2027').trim();
    const requestedUnitId =
      req.user?.role === ROLES.FACULTY_LEADER
        ? String(req.user.unitId || '')
        : String(req.query.unitId || '').trim();

    const unitDoc = requestedUnitId
      ? await Unit.findOne({ _id: requestedUnitId, deletedAt: null }).select('code name').lean()
      : null;

    const unitMatch = unitDoc ? { unitId: unitDoc._id } : {};

    const [
      projects,
      studentProjects,
      publications,
      teachingMaterials,
      ipAssets,
      events,
      researchGroups,
      documents,
      people,
      conversions,
    ] = await Promise.all([
      Project.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ academicYear: -1, createdAt: -1 })
        .limit(300)
        .lean(),
      StudentProject.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ academicYear: -1, createdAt: -1 })
        .limit(300)
        .lean(),
      Publication.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ publishYear: -1, createdAt: -1 })
        .limit(300)
        .lean(),
      TeachingMaterial.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ publishYear: -1, createdAt: -1 })
        .limit(300)
        .lean(),
      IpAsset.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ publishYear: -1, createdAt: -1 })
        .limit(300)
        .lean(),
      Event.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ eventYear: -1, createdAt: -1 })
        .limit(200)
        .lean(),
      ResearchGroup.find({ deletedAt: null, ...unitMatch })
        .populate('unitId', 'code name')
        .sort({ establishedYear: -1 })
        .limit(200)
        .lean(),
      OfficialDocument.find({ deletedAt: null })
        .sort({ issuedDate: -1 })
        .limit(200)
        .lean(),
      Person.find({
        deletedAt: null,
        ...unitMatch,
        ...(req.user?.role === ROLES.FACULTY_LEADER
          ? { personType: { $in: ['lecturer', 'student'] } }
          : {}),
      })
        .populate('unitId', 'code name')
        .sort({ personType: 1, code: 1 })
        .limit(500)
        .lean(),
      ConversionResult.find({
        deletedAt: null,
        isLatestBatch: true,
        academicYear,
        ...unitMatch,
      })
        .sort({ unitCode: 1, personName: 1, convertedHours: -1 })
        .lean(),
    ]);

    // Tổng hợp giờ chuẩn theo giảng viên cho bảng báo cáo M11
    const lecturerMap = new Map();
    for (const c of conversions) {
      const key = c.personId ? String(c.personId) : c.personNameNormalized;
      const cur = lecturerMap.get(key) || {
        personCode: c.personCode || '—',
        personName: c.personName,
        academicDegree: c.academicDegree || '',
        unitName: c.unitName || 'Chưa gắn đơn vị',
        productCount: 0,
        totalPoints: 0,
        totalHours: 0,
      };
      cur.productCount += 1;
      cur.totalPoints = Math.round((cur.totalPoints + (c.convertedPoints || 0)) * 100) / 100;
      cur.totalHours = Math.round((cur.totalHours + (c.convertedHours || 0)) * 100) / 100;
      lecturerMap.set(key, cur);
    }

    const lecturerConversions = Array.from(lecturerMap.values()).sort(
      (a, b) => b.totalHours - a.totalHours
    );

    const totalProjectBudget = projects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
    const totalStudentBudget = studentProjects.reduce((s, p) => s + (Number(p.budget) || 0), 0);
    const totalMaterialBudget = teachingMaterials.reduce((s, m) => s + (Number(m.budget) || 0), 0);
    const totalConvertedHours =
      Math.round(conversions.reduce((s, c) => s + (c.convertedHours || 0), 0) * 100) / 100;
    const totalConvertedPoints =
      Math.round(conversions.reduce((s, c) => s + (c.convertedPoints || 0), 0) * 100) / 100;

    sendSuccess(res, {
      data: {
        meta: {
          scope,
          academicYear,
          unit: unitDoc,
          issuingDept: unitDoc
            ? unitDoc.name.toUpperCase()
            : 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN',
          documentSuffix: unitDoc ? `BC-VHB-${unitDoc.code}` : 'BC-VHB-QLKH',
          reporterName: req.user?.fullName || '',
          generatedAt: new Date().toISOString(),
        },
        overviewStats: {
          projectsTotal: projects.length,
          projectsCompleted: projects.filter((p) => p.status === 'da_nghiem_thu').length,
          totalProjectBudget,
          studentProjectsTotal: studentProjects.length,
          studentProjectsCompleted: studentProjects.filter((p) => p.status === 'da_nghiem_thu').length,
          totalStudentBudget,
          journalsTotal: publications.filter((p) => p.publicationType === 'journal').length,
          proceedingsTotal: publications.filter((p) => p.publicationType === 'proceeding').length,
          publicationsTotal: publications.length,
          teachingMaterialsTotal: teachingMaterials.length,
          totalMaterialBudget,
          ipAssetsTotal: ipAssets.length,
          eventsTotal: events.length,
          researchGroupsTotal: researchGroups.length,
          documentsTotal: documents.length,
          lecturersTotal: people.filter((p) => p.personType === 'lecturer').length,
          expertsTotal: people.filter((p) => p.personType === 'expert').length,
          studentsTotal: people.filter((p) => p.personType === 'student').length,
          convertedLecturers: lecturerConversions.length,
          totalConvertedHours,
          totalConvertedPoints,
        },
        datasets: {
          projects: maskListForUser(projects, req.user),
          studentProjects: maskListForUser(studentProjects, req.user),
          publications,
          teachingMaterials: maskListForUser(teachingMaterials, req.user),
          ipAssets,
          events,
          researchGroups,
          documents,
          people: maskListForUser(people, req.user),
          lecturerConversions,
        },
      },
    });
  })
);

function formatDateForEmail(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(
    2,
    '0'
  )}/${dt.getFullYear()}`;
}

/**
 * Trạng thái dịch vụ gửi Email SMTP & hộp thư Outbox gần nhất (dành cho Quản lý).
 */
router.get(
  '/notifications/email-status',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER),
  (_req, res) => {
    sendSuccess(res, { data: getEmailServiceStatus() });
  }
);

/**
 * Gửi Email nhắc hạn nghiệm thu (SMTP / Simulated Outbox) tới Chủ nhiệm / Chủ biên các đề tài, giáo trình sắp hoặc quá hạn (<= 30 ngày).
 */
router.post(
  '/notifications/send-deadline-reminders',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const in30Days = new Date(startOfToday.getTime() + 30 * 24 * 60 * 60 * 1000);
    const unitScope =
      req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
        ? { unitId: req.user.unitId }
        : {};

    const [dueProjects, dueStudentProjects, dueMaterials] = await Promise.all([
      Project.find({
        deletedAt: null,
        status: 'dang_thuc_hien',
        endDate: { $ne: null, $lte: in30Days },
        ...unitScope,
      })
        .select('code titleVi endDate members')
        .lean(),
      StudentProject.find({
        deletedAt: null,
        status: 'dang_thuc_hien',
        endDate: { $ne: null, $lte: in30Days },
        ...unitScope,
      })
        .select('code titleVi endDate members supervisors')
        .lean(),
      TeachingMaterial.find({
        deletedAt: null,
        status: { $in: ['dang_bien_soan', 'cho_nghiem_thu'] },
        endDate: { $ne: null, $lte: in30Days },
        ...unitScope,
      })
        .select('code title endDate members')
        .lean(),
    ]);

    const personIdsToLookup = new Set();
    const collectLeader = (members = [], leadRoles = ['chu_nhiem', 'truong_nhom', 'chu_bien']) => {
      const lead = members.find((m) => leadRoles.includes(m.role)) || members[0];
      if (lead?.personId) personIdsToLookup.add(String(lead.personId));
      return lead || null;
    };

    const rawTasks = [];
    for (const p of dueProjects) {
      rawTasks.push({
        code: p.code,
        title: p.titleVi,
        endDate: p.endDate,
        lead: collectLeader(p.members, ['chu_nhiem']),
      });
    }
    for (const sp of dueStudentProjects) {
      const lead =
        collectLeader(sp.members, ['truong_nhom', 'chu_nhiem']) ||
        collectLeader(sp.supervisors, ['gvhd_chinh', 'gvhd']);
      rawTasks.push({
        code: sp.code,
        title: sp.titleVi,
        endDate: sp.endDate,
        lead,
      });
    }
    for (const tm of dueMaterials) {
      rawTasks.push({
        code: tm.code,
        title: tm.title,
        endDate: tm.endDate,
        lead: collectLeader(tm.members, ['chu_bien']),
      });
    }

    const peopleDocs = personIdsToLookup.size
      ? await Person.find({
          _id: { $in: Array.from(personIdsToLookup) },
          deletedAt: null,
        })
          .select('_id fullName email code')
          .lean()
      : [];
    const personMap = new Map(peopleDocs.map((p) => [String(p._id), p]));

    const groupedByRecipient = new Map();
    for (const task of rawTasks) {
      const pDoc = task.lead?.personId ? personMap.get(String(task.lead.personId)) : null;
      const recipientName = pDoc?.fullName || task.lead?.fullName || 'Chủ nhiệm đề tài';
      const fallbackSlug = normalizeVietnamese(recipientName).replace(/[^a-z0-9]+/g, '.') || 'chunhiem';
      const email =
        pDoc?.email ||
        task.lead?.email ||
        `${fallbackSlug}@vhb.edu.vn`;
      const diffDays = Math.ceil(
        (new Date(task.endDate).getTime() - startOfToday.getTime()) / (24 * 60 * 60 * 1000)
      );
      const group = groupedByRecipient.get(email) || {
        email,
        recipientName,
        items: [],
      };
      group.items.push({
        code: task.code,
        title: task.title,
        endDateFormatted: formatDateForEmail(task.endDate),
        daysRemaining: diffDays,
      });
      groupedByRecipient.set(email, group);
    }

    const deliveries = [];
    for (const group of groupedByRecipient.values()) {
      const tpl = buildDeadlineReminderTemplate({
        recipientName: group.recipientName,
        items: group.items,
      });
      const result = await sendSystemEmail({
        to: group.email,
        recipientName: group.recipientName,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        category: 'deadline_reminder',
        triggerKey: 'deadline_reminder',
      });
      deliveries.push({
        ...result,
        itemCount: group.items.length,
      });
    }

    const emailStatus = getEmailServiceStatus();
    await recordAudit(req, {
      action: 'SEND_REMINDER_EMAIL',
      module: 'M01',
      targetCode: 'NHAC-HAN-NGHIEM-THU',
      summary: `Gửi ${deliveries.length} thư nhắc hạn nghiệm thu (${rawTasks.length} hồ sơ sắp hoặc quá hạn)`,
      changes: {
        mode: emailStatus.mode,
        sentCount: deliveries.length,
        recordCount: rawTasks.length,
      },
    });

    sendSuccess(res, {
      message:
        deliveries.length === 0
          ? 'Hiện không có hồ sơ nào sắp hoặc quá hạn nghiệm thu cần nhắc.'
          : emailStatus.mode === 'smtp'
            ? `Đã gửi thành công ${deliveries.length} thư nhắc hạn qua máy chủ email (${rawTasks.length} hồ sơ).`
            : `Đã phát hành ${deliveries.length} thư nhắc hạn cho ${rawTasks.length} hồ sơ vào hộp thư thông báo nội bộ.`,
      data: {
        mode: emailStatus.mode,
        sentCount: deliveries.length,
        recordCount: rawTasks.length,
        deliveries,
      },
    });
  })
);

/**
 * Gửi Email nhắc xác nhận giải ngân Phía 2 cho các phiếu chi ở trạng thái 'cho_xac_nhan'.
 */
router.post(
  '/notifications/send-disbursement-reminders',
  requireAuth,
  requireRole(ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER),
  asyncHandler(async (req, res) => {
    const unitScope =
      req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
        ? { unitId: req.user.unitId }
        : {};

    const waitingItems = await Disbursement.find({
      deletedAt: null,
      status: 'cho_xac_nhan',
      ...unitScope,
    })
      .select(
        'requestCode projectCode projectTitle installmentLabel amount recipientPersonId recipientName'
      )
      .lean();

    const personIds = Array.from(
      new Set(
        waitingItems
          .map((d) => (d.recipientPersonId ? String(d.recipientPersonId) : ''))
          .filter(Boolean)
      )
    );
    const peopleDocs = personIds.length
      ? await Person.find({ _id: { $in: personIds }, deletedAt: null })
          .select('_id fullName email')
          .lean()
      : [];
    const personMap = new Map(peopleDocs.map((p) => [String(p._id), p]));

    const groupedByRecipient = new Map();
    for (const d of waitingItems) {
      const pDoc = d.recipientPersonId ? personMap.get(String(d.recipientPersonId)) : null;
      const recipientName = pDoc?.fullName || d.recipientName || 'Chủ nhiệm thụ hưởng';
      const fallbackSlug =
        normalizeVietnamese(recipientName).replace(/[^a-z0-9]+/g, '.') || 'thuhuong';
      const email = pDoc?.email || `${fallbackSlug}@vhb.edu.vn`;
      const group = groupedByRecipient.get(email) || {
        email,
        recipientName,
        items: [],
      };
      group.items.push({
        requestCode: d.requestCode,
        projectCode: d.projectCode,
        installmentLabel: d.installmentLabel,
        amount: d.amount,
      });
      groupedByRecipient.set(email, group);
    }

    const deliveries = [];
    for (const group of groupedByRecipient.values()) {
      const tpl = buildDisbursementReminderTemplate({
        recipientName: group.recipientName,
        items: group.items,
      });
      const result = await sendSystemEmail({
        to: group.email,
        recipientName: group.recipientName,
        subject: tpl.subject,
        text: tpl.text,
        html: tpl.html,
        category: 'disbursement_reminder',
        triggerKey: 'disbursement_confirm_request',
      });
      deliveries.push({
        ...result,
        itemCount: group.items.length,
      });
    }

    const emailStatus = getEmailServiceStatus();
    await recordAudit(req, {
      action: 'SEND_REMINDER_EMAIL',
      module: 'M04',
      targetCode: 'NHAC-XAC-NHAN-KINH-PHI',
      summary: `Gửi ${deliveries.length} thư nhắc xác nhận giải ngân 2 phía (${waitingItems.length} đợt chi chờ xác nhận)`,
      changes: {
        mode: emailStatus.mode,
        sentCount: deliveries.length,
        disbursementCount: waitingItems.length,
      },
    });

    sendSuccess(res, {
      message:
        deliveries.length === 0
          ? 'Hiện không có đợt giải ngân nào đang chờ GV/SV xác nhận.'
          : emailStatus.mode === 'smtp'
            ? `Đã gửi thành công ${deliveries.length} thư nhắc xác nhận kinh phí (${waitingItems.length} đợt chi).`
            : `Đã phát hành ${deliveries.length} thư nhắc xác nhận cho ${waitingItems.length} đợt chi vào hộp thư thông báo nội bộ.`,
      data: {
        mode: emailStatus.mode,
        sentCount: deliveries.length,
        disbursementCount: waitingItems.length,
        deliveries,
      },
    });
  })
);

export default router;
