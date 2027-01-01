import { ROLES } from '../../config/permissions.js';
import { buildOfficialCertificateMeta } from '../../shared/utils/certificateSerial.js';
import { formatPersonWithDegree } from '../../shared/utils/personFormat.js';
import { Unit } from '../catalogs/unit.model.js';
import { Person } from '../people/person.model.js';
import { dispatchTriggeredEmailInBackground } from './email.service.js';
import { getRuntimeSettings } from './systemSetting.service.js';
import { User } from './user.model.js';

/**
 * Tra cứu địa chỉ Email thực tế của Chủ nhiệm đề tài (hoặc người nộp thuyết minh).
 */
async function resolveProjectLeaderContact(projectDoc = {}) {
  const members = Array.isArray(projectDoc.members) ? projectDoc.members : [];
  const leader =
    members.find((m) => m.role === 'chu_nhiem' || m.role === 'truong_nhom') ||
    members[0] ||
    {};

  let email = String(leader.email || '').trim().toLowerCase();
  let fullName = formatPersonWithDegree(leader.academicDegree, leader.fullName) || 'Chủ nhiệm đề tài';

  if ((!email || !email.includes('@')) && leader.personId) {
    const p = await Person.findOne({ _id: leader.personId, deletedAt: null })
      .select('email fullName academicDegree')
      .lean();
    if (p) {
      email = String(p.email || '').trim().toLowerCase();
      fullName = formatPersonWithDegree(p.academicDegree, p.fullName) || fullName;
    }
  }

  if ((!email || !email.includes('@')) && projectDoc.proposalWorkflow?.submittedBy) {
    const u = await User.findOne({
      _id: projectDoc.proposalWorkflow.submittedBy,
      deletedAt: null,
    })
      .select('email fullName')
      .lean();
    if (u?.email) {
      email = String(u.email).trim().toLowerCase();
      if (!leader.fullName) fullName = u.fullName || fullName;
    }
  }

  const coMembers = members
    .filter((m) => m !== leader)
    .map((m) => formatPersonWithDegree(m.academicDegree, m.fullName))
    .filter(Boolean);

  return { email, fullName, coMembers };
}

async function resolveUnitName(unitId) {
  if (!unitId) return '';
  if (typeof unitId === 'object' && unitId.name) return unitId.name;
  const u = await Unit.findOne({ _id: unitId, deletedAt: null }).select('name').lean();
  return u?.name || '';
}

export function notifyAccountProvisioned({
  email,
  fullName,
  username,
  personCode = '',
  roleLabel = '',
  unitName = '',
  temporaryPassword = '',
}) {
  if (!email || !String(email).includes('@')) return;
  dispatchTriggeredEmailInBackground({
    triggerKey: 'account_provisioned',
    templateKey: 'account_provisioned',
    to: email,
    recipientName: fullName,
    payload: {
      recipientName: fullName,
      username,
      personCode,
      roleLabel,
      unitName,
      temporaryPassword,
    },
  });
}

export function notifyAdminPasswordReset({
  email,
  fullName,
  username,
  personCode = '',
  newPassword,
  actorName = 'Quản trị viên Hệ thống',
}) {
  if (!email || !String(email).includes('@')) return;
  dispatchTriggeredEmailInBackground({
    triggerKey: 'admin_password_reset',
    templateKey: 'admin_password_reset',
    to: email,
    recipientName: fullName,
    payload: {
      recipientName: fullName,
      username,
      personCode,
      newPassword,
      actorName,
    },
  });
}

export function notifyProposalSubmitted({ projectDoc, isStudentProject = false }) {
  Promise.resolve()
    .then(async () => {
      if (!projectDoc) return;
      const [{ email, fullName }, unitName, facultyLeaders] = await Promise.all([
        resolveProjectLeaderContact(projectDoc),
        resolveUnitName(projectDoc.unitId),
        projectDoc.unitId
          ? User.find({
              deletedAt: null,
              isActive: { $ne: false },
              role: ROLES.FACULTY_LEADER,
              unitId: projectDoc.unitId?._id || projectDoc.unitId,
            })
              .select('email fullName')
              .lean()
          : Promise.resolve([]),
      ]);

      const modulePath = isStudentProject ? '/nckh-sinh-vien' : '/de-tai';
      const categoryLabel = isStudentProject
        ? 'Đề tài NCKH & Khởi nghiệp Sinh viên'
        : `Đề tài NCKH Giảng viên (${projectDoc.level || 'Cấp Trường'})`;

      if (email && email.includes('@')) {
        dispatchTriggeredEmailInBackground({
          triggerKey: 'proposal_submitted',
          templateKey: 'proposal_submitted',
          to: email,
          recipientName: fullName,
          payload: {
            isForFacultyLeader: false,
            projectCode: projectDoc.code,
            projectTitle: projectDoc.titleVi,
            leaderName: fullName,
            categoryLabel,
            unitName,
            academicYear: projectDoc.academicYear,
            proposedBudget: projectDoc.proposalWorkflow?.proposedBudget || 0,
            modulePath,
          },
        });
      }

      for (const dean of facultyLeaders) {
        if (!dean.email || !dean.email.includes('@') || dean.email.toLowerCase() === email) {
          continue;
        }
        dispatchTriggeredEmailInBackground({
          triggerKey: 'proposal_submitted',
          templateKey: 'proposal_submitted',
          to: dean.email,
          recipientName: dean.fullName,
          payload: {
            isForFacultyLeader: true,
            projectCode: projectDoc.code,
            projectTitle: projectDoc.titleVi,
            leaderName: fullName,
            categoryLabel,
            unitName,
            academicYear: projectDoc.academicYear,
            proposedBudget: projectDoc.proposalWorkflow?.proposedBudget || 0,
            modulePath,
          },
        });
      }
    })
    .catch(() => {});
}

export function notifyProposalFacultyReviewed({
  projectDoc,
  isStudentProject = false,
  isApproved,
  reviewerName = '',
  comment = '',
}) {
  Promise.resolve()
    .then(async () => {
      if (!projectDoc) return;
      const [{ email, fullName }, unitName] = await Promise.all([
        resolveProjectLeaderContact(projectDoc),
        resolveUnitName(projectDoc.unitId),
      ]);
      if (!email || !email.includes('@')) return;

      dispatchTriggeredEmailInBackground({
        triggerKey: 'proposal_faculty_reviewed',
        templateKey: 'proposal_faculty_reviewed',
        to: email,
        recipientName: fullName,
        payload: {
          decision: isApproved ? 'approved' : 'revision_requested',
          projectCode: projectDoc.code,
          projectTitle: projectDoc.titleVi,
          unitName,
          reviewerName,
          comment,
          modulePath: isStudentProject ? '/nckh-sinh-vien' : '/de-tai',
        },
      });
    })
    .catch(() => {});
}

export function notifyProposalOfficeApproved({
  projectDoc,
  isStudentProject = false,
  isApproved,
  approvedBudget = 0,
  officialDecisionNo = '',
  contractNumber = '',
  reviewerName = '',
  comment = '',
}) {
  Promise.resolve()
    .then(async () => {
      if (!projectDoc) return;
      const { email, fullName } = await resolveProjectLeaderContact(projectDoc);
      if (!email || !email.includes('@')) return;

      dispatchTriggeredEmailInBackground({
        triggerKey: 'proposal_office_approved',
        templateKey: 'proposal_office_approved',
        to: email,
        recipientName: fullName,
        payload: {
          decision: isApproved ? 'approved' : 'revision_requested',
          projectCode: projectDoc.code,
          projectTitle: projectDoc.titleVi,
          approvedBudget,
          officialDecisionNo,
          contractNumber,
          reviewerName,
          comment,
          modulePath: isStudentProject ? '/nckh-sinh-vien' : '/de-tai',
        },
      });
    })
    .catch(() => {});
}

export function notifyProjectAcceptedWithCertificate({
  previousStatus = '',
  updatedDoc = null,
  isStudentProject = false,
}) {
  if (!updatedDoc || previousStatus === 'da_nghiem_thu' || updatedDoc.status !== 'da_nghiem_thu') {
    return;
  }

  Promise.resolve()
    .then(async () => {
      const [{ email, fullName, coMembers }, unitName] = await Promise.all([
        resolveProjectLeaderContact(updatedDoc),
        resolveUnitName(updatedDoc.unitId),
      ]);
      if (!email || !email.includes('@')) return;

      const certMeta = buildOfficialCertificateMeta({
        code: updatedDoc.code,
        academicYear: updatedDoc.academicYear,
        gradeCode: updatedDoc.councilEvaluation?.gradeCode || '',
        gradeLabel: updatedDoc.councilEvaluation?.gradeLabel || '',
        awards: updatedDoc.awards || null,
        categoryKey: isStudentProject ? 'student_project' : 'lecturer_project',
      });

      dispatchTriggeredEmailInBackground({
        triggerKey: 'project_accepted_certificate',
        templateKey: 'project_accepted_certificate',
        to: email,
        recipientName: fullName,
        payload: {
          projectCode: updatedDoc.code,
          projectTitle: updatedDoc.titleVi,
          teamMembersText: coMembers.join(', '),
          unitName,
          decisionNumber:
            updatedDoc.councilEvaluation?.decisionNumber ||
            updatedDoc.assignmentDecisionNo ||
            '',
          gradeLabel: updatedDoc.councilEvaluation?.gradeLabel || 'Đạt',
          averageScore: updatedDoc.councilEvaluation?.averageScore ?? null,
          honorHeading: certMeta.honorHeading,
          certificateSerial: certMeta.certificateSerial,
          registryBookNo: certMeta.registryBookNo,
        },
      });
    })
    .catch(() => {});
}

export function notifyDisbursementReviewResult({
  disbursementDoc,
  projectDoc,
  decision = 'approved',
  note = '',
}) {
  Promise.resolve()
    .then(async () => {
      if (!disbursementDoc) return;
      const { email, fullName } = await resolveProjectLeaderContact(projectDoc || {});
      if (!email || !email.includes('@')) return;

      dispatchTriggeredEmailInBackground({
        triggerKey: 'disbursement_review_result',
        templateKey: 'disbursement_review_result',
        to: email,
        recipientName: disbursementDoc.recipientName || fullName,
        payload: {
          decision,
          requestCode: disbursementDoc.requestCode,
          projectCode: disbursementDoc.projectCode,
          projectTitle: disbursementDoc.projectTitle || projectDoc?.titleVi || '',
          installmentLabel: disbursementDoc.installmentLabel,
          amount: disbursementDoc.amount,
          note,
          modulePath: disbursementDoc.refModule === 'M05' ? '/nckh-sinh-vien' : '/de-tai',
        },
      });
    })
    .catch(() => {});
}

export function notifyDisbursementDisbursedPhase1({ disbursementDoc, projectDoc }) {
  Promise.resolve()
    .then(async () => {
      if (!disbursementDoc) return;
      const { email, fullName } = await resolveProjectLeaderContact(projectDoc || {});
      if (!email || !email.includes('@')) return;

      dispatchTriggeredEmailInBackground({
        triggerKey: 'disbursement_confirm_request',
        templateKey: 'disbursement_confirm_request',
        to: email,
        recipientName: disbursementDoc.recipientName || fullName,
        payload: {
          items: [
            {
              requestCode: disbursementDoc.requestCode,
              projectCode: disbursementDoc.projectCode,
              installmentLabel: disbursementDoc.installmentLabel,
              amount: disbursementDoc.amount,
              voucherNo: disbursementDoc.voucherNo || '',
            },
          ],
          modulePath: disbursementDoc.refModule === 'M05' ? '/nckh-sinh-vien' : '/de-tai',
        },
      });
    })
    .catch(() => {});
}

export function notifyDisbursementDiscrepancy({ disbursementDoc, reporterName = '', issueNote = '' }) {
  Promise.resolve()
    .then(async () => {
      if (!disbursementDoc) return;
      const cfg = await getRuntimeSettings();
      const targetEmail = String(cfg.contactEmail || '').trim();
      if (!targetEmail || !targetEmail.includes('@')) return;

      dispatchTriggeredEmailInBackground({
        triggerKey: 'disbursement_discrepancy_alert',
        templateKey: 'disbursement_discrepancy_alert',
        to: targetEmail,
        recipientName: cfg.departmentName || 'Phòng Quản lý Khoa học và Xuất bản',
        payload: {
          reporterName,
          requestCode: disbursementDoc.requestCode,
          projectCode: disbursementDoc.projectCode,
          installmentLabel: disbursementDoc.installmentLabel,
          amount: disbursementDoc.amount,
          issueNote,
        },
      });
    })
    .catch(() => {});
}
