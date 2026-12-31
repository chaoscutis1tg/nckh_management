import mongoose from 'mongoose';
import { ROLES } from '../../config/permissions.js';
import { ApiError } from '../utils/apiResponse.js';

export const PROPOSAL_STAGES = [
  'none',
  'faculty_review',
  'office_review',
  'approved',
  'revision_requested',
];

/**
 * Bản chụp nhân sự tại thời điểm ghi nhận hồ sơ (Mục 8: nhúng trong đề tài, bài báo, hội đồng).
 * Khi dùng trong Hội đồng nghiệm thu (UC11), hỗ trợ lưu thêm điểm chấm riêng (score) và nhận xét phản biện (comment).
 */
export const personSnapshotSchema = new mongoose.Schema(
  {
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      default: null,
    },
    fullName: { type: String, required: true, trim: true },
    code: { type: String, trim: true, default: '' },
    academicDegree: { type: String, trim: true, default: '' },
    unitName: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, required: true, trim: true },
    score: { type: Number, min: 0, max: 100, default: null },
    comment: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Quy trình đăng ký & phê duyệt đề xuất đề tài trực tuyến 3 cấp:
 * 1. GV / Nhóm SV gửi Đề xuất (faculty_review)
 * 2. Trưởng khoa sơ duyệt cấp Khoa (office_review hoặc revision_requested)
 * 3. Phòng QLKH&XB phê duyệt chính thức & cấp kinh phí (approved hoặc revision_requested)
 */
export const proposalWorkflowSchema = new mongoose.Schema(
  {
    stage: { type: String, enum: PROPOSAL_STAGES, default: 'none', index: true },
    proposedBudget: { type: Number, min: 0, default: 0 },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    submittedByName: { type: String, trim: true, default: '' },
    submittedAt: { type: Date, default: null },
    facultyReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    facultyReviewerName: { type: String, trim: true, default: '' },
    facultyReviewedAt: { type: Date, default: null },
    facultyDecision: { type: String, enum: ['', 'approved', 'revision_requested'], default: '' },
    facultyComment: { type: String, trim: true, default: '' },
    officeReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    officeReviewerName: { type: String, trim: true, default: '' },
    officeReviewedAt: { type: Date, default: null },
    officeDecision: { type: String, enum: ['', 'approved', 'revision_requested'], default: '' },
    officeComment: { type: String, trim: true, default: '' },
    officialDecisionNo: { type: String, trim: true, default: '' },
    batchName: { type: String, trim: true, default: '' },
    isLateSubmission: { type: Boolean, default: false },
  },
  { _id: false }
);

/**
 * Hội đồng và kết quả đánh giá (UC11 - dùng chung cho M04, M05, M07).
 */
export const councilEvaluationSchema = new mongoose.Schema(
  {
    decisionNumber: { type: String, trim: true, default: '' },
    decisionDate: { type: Date, default: null },
    members: { type: [personSnapshotSchema], default: [] },
    averageScore: { type: Number, min: 0, max: 100, default: null },
    gradeCode: { type: String, trim: true, default: '' },
    gradeLabel: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

/**
 * Kiểm tra cảnh báo UC11: Thành viên hội đồng trùng với thành viên thực hiện đề tài.
 */
export const detectCouncilMemberConflicts = (recordMembers = [], councilMembers = []) => {
  const memberIds = new Set(
    recordMembers.map((m) => (m.personId ? String(m.personId) : m.fullName?.toLowerCase())).filter(Boolean)
  );
  return councilMembers.filter((cm) => {
    const key = cm.personId ? String(cm.personId) : cm.fullName?.toLowerCase();
    return key && memberIds.has(key);
  });
};

/**
 * Tự động tính điểm trung bình Hội đồng (làm tròn 1 chữ số thập phân) từ các phiếu chấm thành viên hợp lệ.
 */
export function computeCouncilAverageFromMembers(councilMembers = []) {
  const validScores = (councilMembers || [])
    .map((m) => (m?.score === '' || m?.score === null || m?.score === undefined ? null : Number(m.score)))
    .filter((n) => typeof n === 'number' && !Number.isNaN(n) && n >= 0 && n <= 100);
  if (validScores.length === 0) return null;
  const sum = validScores.reduce((acc, s) => acc + s, 0);
  return Math.round((sum / validScores.length) * 10) / 10;
}

/**
 * Kiểm tra đề tài đã khóa tự động sau khi có Quyết định nghiệm thu & tất toán 100% kinh phí hay chưa.
 */
export function isProjectLockedAfterSettlement(doc) {
  if (!doc) return false;
  if (doc.isUnlockedByAdmin) return false;
  if (doc.status !== 'da_nghiem_thu') return false;
  const hasCouncilDecision = Boolean(
    doc.councilEvaluation?.decisionNumber ||
      doc.councilEvaluation?.gradeCode ||
      doc.councilEvaluation?.averageScore !== null
  );
  if (!hasCouncilDecision) return false;
  const isFullySettled =
    Number(doc.budget || 0) === 0 || doc.paymentStatus === 'da_chi_du';
  return isFullySettled;
}

function serializeMemberIdentityList(list = []) {
  return (list || [])
    .map((m) => `${m.personId ? String(m.personId) : m.fullName?.trim().toLowerCase()}:${m.role || ''}`)
    .join('|');
}

/**
 * Chặn sửa thành viên thực hiện / GVHD / kinh phí khi hồ sơ đã khóa quyết toán (chỉ Admin mới được phép sửa hoặc mở khóa).
 */
export function assertSettlementLockNotViolated(currentDoc, nextPayload, user) {
  if (!isProjectLockedAfterSettlement(currentDoc)) return;
  if (user?.role === ROLES.ADMIN) return;

  const budgetChanged =
    nextPayload.budget !== undefined &&
    Number(nextPayload.budget || 0) !== Number(currentDoc.budget || 0);

  const membersChanged =
    Array.isArray(nextPayload.members) &&
    serializeMemberIdentityList(nextPayload.members) !==
      serializeMemberIdentityList(currentDoc.members);

  const supervisorsChanged =
    Array.isArray(nextPayload.supervisors) &&
    serializeMemberIdentityList(nextPayload.supervisors) !==
      serializeMemberIdentityList(currentDoc.supervisors);

  if (budgetChanged || membersChanged || supervisorsChanged) {
    throw new ApiError(
      403,
      'Đề tài đã có Quyết định nghiệm thu và tất toán đủ 100% kinh phí nên hệ thống đã tự động khóa danh sách thành viên & kinh phí. Chỉ Quản trị viên mới có quyền mở khóa điều chỉnh.'
    );
  }
}

/**
 * Plugin bổ sung trường xóa mềm (UC07), dấu vết người tạo/cập nhật (UC05, UC06)
 * và chỉ mục kép chuẩn ESR ({ deletedAt: 1, createdAt: -1 }) cho phân trang mặc định tốc độ cao.
 */
export const auditAndSoftDeletePlugin = (schema) => {
  schema.add({
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deletedAt: { type: Date, default: null, index: true },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  });
  schema.index({ deletedAt: 1, createdAt: -1 });
  schema.index({ deletedAt: 1, updatedAt: -1 });
};
