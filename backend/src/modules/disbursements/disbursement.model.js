import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const DISBURSEMENT_MODULES = ['M04', 'M05'];

export const DISBURSEMENT_STATUSES = [
  'cho_duyet', // Chờ phê duyệt đơn đề xuất
  'da_duyet', // Đã duyệt chi – chờ chuyển tiền
  'cho_xac_nhan', // Phía 1 (QLKH&XB) đã giải ngân – Chờ Phía 2 (GV/SV) xác nhận nhận tiền
  'da_chi_tra', // Hoàn tất chi trả – Đã xác nhận đủ 2 phía
  'tu_choi', // Từ chối / Yêu cầu bổ sung hồ sơ
];

export const PAYMENT_METHODS = ['chuyen_khoan', 'tien_mat'];

const disbursementSchema = new mongoose.Schema(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    refModule: {
      type: String,
      enum: DISBURSEMENT_MODULES,
      required: true,
      index: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    projectCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    projectTitle: {
      type: String,
      required: true,
      trim: true,
    },
    projectTitleNormalized: {
      type: String,
      index: true,
      default: '',
    },
    projectBudgetSnapshot: {
      type: Number,
      min: 0,
      default: 0,
    },
    academicYear: {
      type: String,
      trim: true,
      default: '2026-2027',
      index: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    unitCode: {
      type: String,
      trim: true,
      default: '',
    },
    unitName: {
      type: String,
      trim: true,
      default: '',
    },
    // Danh sách personId thành viên/GVHD đề tài để phân quyền RBAC truy vấn nhanh theo chỉ mục
    participantPersonIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Person' }],
      default: [],
      index: true,
    },
    installmentNo: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    installmentLabel: {
      type: String,
      required: true,
      trim: true,
      default: 'Đợt 1 – Tạm ứng thực hiện đề tài',
    },
    percentOfBudget: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    proposalNote: {
      type: String,
      trim: true,
      default: '',
    },
    paymentMethod: {
      type: String,
      enum: PAYMENT_METHODS,
      default: 'chuyen_khoan',
    },
    voucherNo: {
      type: String,
      trim: true,
      default: '',
    },
    evidenceUrl: {
      type: String,
      trim: true,
      default: '',
    },
    // Người thụ hưởng / Chủ nhiệm xác nhận Phía 2
    recipientPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      default: null,
      index: true,
    },
    recipientName: {
      type: String,
      required: true,
      trim: true,
    },
    recipientNameNormalized: {
      type: String,
      index: true,
      default: '',
    },
    recipientRoleLabel: {
      type: String,
      trim: true,
      default: 'Chủ nhiệm đề tài',
    },
    status: {
      type: String,
      enum: DISBURSEMENT_STATUSES,
      default: 'cho_duyet',
      index: true,
    },
    // Dấu vết Phía 1 (Chuyên viên lập đề xuất / Quản trị duyệt & giải ngân)
    proposedByName: {
      type: String,
      trim: true,
      default: '',
    },
    proposedByRole: {
      type: String,
      trim: true,
      default: '',
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedByName: {
      type: String,
      trim: true,
      default: '',
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    staffDisbursedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    staffDisbursedByName: {
      type: String,
      trim: true,
      default: '',
    },
    staffDisbursedAt: {
      type: Date,
      default: null,
    },
    // Dấu vết Phía 2 (Giảng viên / Sinh viên xác nhận đã nhận tiền trên hệ thống)
    recipientConfirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recipientConfirmedByName: {
      type: String,
      trim: true,
      default: '',
    },
    recipientConfirmedAt: {
      type: Date,
      default: null,
    },
    recipientConfirmedAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    recipientNote: {
      type: String,
      trim: true,
      default: '',
    },
    hasRecipientIssue: {
      type: Boolean,
      default: false,
    },
    recipientIssueNote: {
      type: String,
      trim: true,
      default: '',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

disbursementSchema.plugin(auditAndSoftDeletePlugin);

// Chỉ mục kép chuẩn ESR (deletedAt: 1 đứng đầu) tối ưu truy vấn danh sách & gom nhóm
disbursementSchema.index({
  deletedAt: 1,
  refModule: 1,
  projectId: 1,
  installmentNo: 1,
  createdAt: -1,
});
disbursementSchema.index({
  deletedAt: 1,
  refModule: 1,
  status: 1,
  unitId: 1,
  createdAt: -1,
});
disbursementSchema.index({
  deletedAt: 1,
  participantPersonIds: 1,
  status: 1,
  createdAt: -1,
});

disbursementSchema.pre('save', function preSave() {
  if (this.isModified('projectTitle')) {
    this.projectTitleNormalized = normalizeVietnamese(this.projectTitle);
  }
  if (this.isModified('recipientName')) {
    this.recipientNameNormalized = normalizeVietnamese(this.recipientName);
  }
});

export const Disbursement = mongoose.model('Disbursement', disbursementSchema);
