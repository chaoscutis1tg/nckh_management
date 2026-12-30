import mongoose from 'mongoose';

/**
 * Bản chụp nhân sự tại thời điểm ghi nhận hồ sơ (Mục 8: nhúng trong đề tài, bài báo, hội đồng).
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
};
