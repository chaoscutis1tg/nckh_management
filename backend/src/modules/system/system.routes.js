import { Router } from 'express';
import { z } from 'zod';
import { getDbStatus } from '../../config/db.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { formatSuggestedCode } from '../../shared/utils/codeGenerator.js';
import { suggestEvaluationGrade } from '../../shared/utils/grading.js';
import { buildRoleScopeFilter, maskListForUser, mergeQueryWithScope } from '../../shared/utils/scopeFilter.js';
import { User } from './user.model.js';
import { AuditLog } from './auditLog.model.js';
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
  { code: 'M01', name: 'Hệ thống', description: 'Đăng nhập, tài khoản, phân quyền, nhật ký hoạt động', phase: 1, status: 'completed' },
  { code: 'M02', name: 'Danh mục', description: 'Đơn vị, lĩnh vực, cấp, trạng thái, phân loại, thang xếp loại', phase: 1, status: 'completed' },
  { code: 'M03', name: 'Hồ sơ con người', description: 'Giảng viên, chuyên gia (F07), sinh viên, Nhập/Xuất Excel', phase: 1, status: 'completed' },
  { code: 'M04', name: 'Đề tài & nhiệm vụ', description: 'Đề tài KHCN&ĐMST, nhiệm vụ KHCN&ĐMST (F01, UC11)', phase: 2, status: 'completed' },
  { code: 'M05', name: 'NCKH sinh viên', description: 'Đề tài sinh viên, GVHD, hội đồng & giải thưởng (F02)', phase: 2, status: 'completed' },
  { code: 'M06', name: 'Công bố khoa học', description: 'Bài báo tạp chí, kỷ yếu hội thảo, kiểm tra DOI (F03)', phase: 2, status: 'completed' },
  { code: 'M07', name: 'Tài liệu giảng dạy', description: 'Giáo trình, bài giảng (thang điểm HĐ riêng), sách CK/TK (F04)', phase: 3, status: 'completed' },
  { code: 'M08', name: 'SHTT & triển lãm', description: 'Văn bằng sở hữu trí tuệ (F05), triển lãm & sản phẩm trưng bày (F06)', phase: 3, status: 'completed' },
  { code: 'M09', name: 'Nhóm nghiên cứu', description: 'Nhóm nghiên cứu tiềm năng, nhóm mạnh, kế hoạch 3–5 năm (F08)', phase: 4, status: 'completed' },
  { code: 'M10', name: 'Quản lý văn bản', description: 'Văn bản KHCN 4 cấp: Phòng, Trường, Bộ, Nhà nước (F09)', phase: 4, status: 'completed' },
  { code: 'M11', name: 'Quy đổi & báo cáo', description: 'Công thức quy đổi điểm/giờ, thống kê, xuất Excel', phase: 5, status: 'completed' },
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

function buildModuleScopedMatches(user) {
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
          { deletedAt: null },
          buildRoleScopeFilter(user, {
            personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
            normalizedNameFields: ['leaderNameNormalized'],
            rawNameFields: ['members.fullName'],
          })
        ),
    studentProjectMatch: mergeQueryWithScope(
      { deletedAt: null },
      buildRoleScopeFilter(user, {
        personIdFields: ['members.personId', 'supervisors.personId'],
        normalizedNameFields: ['leaderNameNormalized'],
        rawNameFields: ['members.fullName', 'supervisors.fullName'],
      })
    ),
    publicationMatch: mergeQueryWithScope(
      { deletedAt: null },
      buildRoleScopeFilter(user, {
        personIdFields: ['authors.personId'],
        normalizedNameFields: ['authorsNormalized'],
        rawNameFields: ['authors.fullName'],
      })
    ),
    materialMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null },
          buildRoleScopeFilter(user, {
            personIdFields: ['members.personId', 'councilEvaluation.members.personId'],
            normalizedNameFields: ['editorNameNormalized'],
            rawNameFields: ['members.fullName'],
          })
        ),
    ipAssetMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null },
          buildRoleScopeFilter(user, {
            personIdFields: ['authors.personId'],
            normalizedNameFields: ['authorsNormalized'],
            rawNameFields: ['authors.fullName'],
          })
        ),
    eventMatch: isStudent
      ? { _id: null }
      : mergeQueryWithScope(
          { deletedAt: null },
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
          { deletedAt: null, isLatestBatch: true },
          buildRoleScopeFilter(user, {
            personIdFields: ['personId'],
            normalizedNameFields: ['personNameNormalized'],
          })
        ),
  };
}

router.get('/health', (_req, res) => {
  sendSuccess(res, {
    message: 'API Hệ thống Quản lý NCKH VHB đang hoạt động',
    data: {
      service: 'nckh-vhb-backend',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      mongodb: getDbStatus(),
    },
  });
});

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
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const in30Days = new Date(startOfToday.getTime() + 30 * 24 * 60 * 60 * 1000);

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

    const scoped = buildModuleScopedMatches(req.user);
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
        .select('requestCode refModule projectCode projectTitle installmentLabel amount status recipientName hasRecipientIssue')
        .sort({ updatedAt: -1 })
        .limit(12)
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
      refModule: d.refModule,
      path: d.refModule === 'M05' ? '/nckh-sinh-vien?tab=disbursements' : '/de-tai?cat=disbursements',
    }));
    const pendingDisbursementApprovalCount = disbursementAlerts.filter(
      (d) => d.status === 'cho_duyet' || d.status === 'da_duyet'
    ).length;
    const pendingDisbursementConfirmCount = disbursementAlerts.filter(
      (d) => d.status === 'cho_xac_nhan'
    ).length;

    const personMap = new Map(peopleByType.map((r) => [r._id, r.count]));
    const lecturersCount = personMap.get('lecturer') || 0;
    const expertsCount = personMap.get('expert') || 0;
    const studentsCount = personMap.get('student') || 0;

    const pubMap = new Map(pubsByType.map((r) => [r._id, r.count]));
    const journalsCount = pubMap.get('journal') || 0;
    const proceedingsCount = pubMap.get('proceeding') || 0;

    sendSuccess(res, {
      data: {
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
        },
        deadlineAlerts,
        disbursementAlerts,
        recentLogs,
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
    },
  },
];

router.get(
  '/dashboard/analytics',
  requireAuth,
  asyncHandler(async (req, res) => {
    const now = Date.now();
    const scopeKey = resolveAnalyticsScopeKey(req.user);
    const cachedEntry = analyticsCacheByScope.get(scopeKey);
    if (req.query.refresh !== '1' && cachedEntry && cachedEntry.expiresAt > now) {
      return sendSuccess(res, { data: cachedEntry.payload });
    }

    const scoped = buildModuleScopedMatches(req.user);
    const unitQuery =
      req.user?.role === ROLES.FACULTY_LEADER && req.user?.unitId
        ? { _id: req.user.unitId, deletedAt: null }
        : { deletedAt: null, isActive: true };

    const [
      units,
      [projFacet],
      [stuProjFacet],
      [pubFacet],
      [tmFacet],
      [ipFacet],
      eventsCount,
      researchGroupsCount,
      peopleByType,
    ] = await Promise.all([
      Unit.find(unitQuery).sort({ code: 1 }).select('_id code name').lean(),
      Project.aggregate(buildAcademicYearFacet(scoped.projectMatch)),
      StudentProject.aggregate(buildAcademicYearFacet(scoped.studentProjectMatch)),
      Publication.aggregate(buildPublishYearFacet('publicationType', scoped.publicationMatch)),
      TeachingMaterial.aggregate(buildPublishYearFacet('status', scoped.materialMatch)),
      IpAsset.aggregate(buildPublishYearFacet('status', scoped.ipAssetMatch)),
      Event.countDocuments(scoped.eventMatch),
      ResearchGroup.countDocuments(scoped.researchGroupMatch),
      Person.aggregate([
        { $match: scoped.personMatch },
        { $group: { _id: '$personType', count: { $sum: 1 } } },
      ]),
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
    const projYearMap = toMap(projFacet?.byYear);
    const stuYearMap = toMap(stuProjFacet?.byYear);
    const pubYearMap = toMap(pubFacet?.byYear);
    const tmYearMap = toMap(tmFacet?.byYear);
    const ipYearMap = toMap(ipFacet?.byYear);

    const yearSet = new Set([currentYear - 2, currentYear - 1, currentYear]);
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
        projects: pCount,
        publications: pubCount,
        materialsAndIp: tmCount,
        total: pCount + pubCount + tmCount,
      };
    });

    const personMap = toMap(peopleByType);
    const peopleDistribution = [
      { key: 'lecturer', name: 'Giảng viên', value: personMap.get('lecturer') || 0, color: '#3447A5' },
      { key: 'expert', name: 'Chuyên gia', value: personMap.get('expert') || 0, color: '#0D9488' },
      { key: 'student', name: 'Sinh viên NCKH', value: personMap.get('student') || 0, color: '#2563EB' },
    ];

    const payload = {
      byUnit,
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

export default router;
