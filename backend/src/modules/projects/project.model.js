import mongoose from 'mongoose';
import { PROJECT_STATUSES } from '../../config/constants.js';
import {
  auditAndSoftDeletePlugin,
  councilEvaluationSchema,
  personSnapshotSchema,
  proposalWorkflowSchema,
} from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const PROJECT_CATEGORIES = ['de_tai', 'nhiem_vu'];
export const RESEARCH_TYPES = ['co_ban', 'ung_dung', 'trien_khai'];
export const PROJECT_MEMBER_ROLES = ['chu_nhiem', 'thu_ky', 'thanh_vien_chinh', 'thanh_vien'];
export const PROJECT_PAYMENT_STATUSES = [
  'khong_kinh_phi',
  'chua_chi',
  'cho_duyet_chi',
  'dang_giai_ngan',
  'cho_xac_nhan',
  'da_chi_du',
];

const outputItemSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    description: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const hostOrgSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: 'Trường Đại học Victoria Hòa Bình' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, default: '' },
    headName: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const partnerOrgSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    organizationType: { type: String, trim: true, default: '' }, // doanh_nghiep | benh_vien | so_ban_nganh | vien_truong | khac
    contactPerson: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    transferContent: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const extensionRecordSchema = new mongoose.Schema(
  {
    extensionNo: { type: Number, min: 1, max: 3, default: 1 },
    decisionNo: { type: String, trim: true, default: '' },
    previousEndDate: { type: Date, default: null },
    extendedEndDate: { type: Date, default: null },
    extendedMonths: { type: Number, min: 1, max: 24, default: 3 },
    reason: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const thesisDetailsSchema = new mongoose.Schema(
  {
    urgencyAndOverview: { type: String, trim: true, default: '' },
    objectives: { type: String, trim: true, default: '' },
    scopeAndSubjects: { type: String, trim: true, default: '' },
    methodology: { type: String, trim: true, default: '' },
    expectedImpact: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    recordCategory: {
      type: String,
      enum: PROJECT_CATEGORIES,
      default: 'de_tai',
      index: true,
    },
    titleVi: {
      type: String,
      required: true,
      trim: true,
    },
    titleNormalized: {
      type: String,
      index: true,
    },
    titleEn: {
      type: String,
      trim: true,
      default: '',
    },
    level: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'dang_thuc_hien',
      index: true,
    },
    field: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    researchTypes: {
      type: [{ type: String, enum: RESEARCH_TYPES }],
      default: ['ung_dung'],
    },
    academicYear: {
      type: String,
      trim: true,
      default: '2026-2027',
      index: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    durationMonths: {
      type: Number,
      min: 1,
      max: 60,
      default: 12,
    },
    contractNumber: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    contractSignedDate: {
      type: Date,
      default: null,
    },
    assignmentDecisionNo: {
      type: String,
      trim: true,
      default: '',
    },
    assignmentDecisionDate: {
      type: Date,
      default: null,
    },
    midtermReportStatus: {
      type: String,
      enum: ['chua_den_ky', 'da_nop', 'dat_yeu_cau', 'can_bo_sung'],
      default: 'chua_den_ky',
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    hostOrganization: {
      type: hostOrgSchema,
      default: () => ({ name: 'Trường Đại học Victoria Hòa Bình' }),
    },
    partnerOrganization: {
      type: partnerOrgSchema,
      default: () => ({}),
    },
    thesisDetails: {
      type: thesisDetailsSchema,
      default: () => ({}),
    },
    extensions: {
      type: [extensionRecordSchema],
      default: [],
    },
    members: {
      type: [personSnapshotSchema],
      default: [],
    },
    leaderNameNormalized: {
      type: String,
      index: true,
      default: '',
    },
    councilEvaluation: {
      type: councilEvaluationSchema,
      default: () => ({}),
    },
    outputs: {
      scientific: { type: outputItemSchema, default: () => ({}) },
      training: { type: outputItemSchema, default: () => ({}) },
      application: { type: outputItemSchema, default: () => ({}) },
    },
    budget: {
      type: Number,
      min: 0,
      default: 0,
    },
    schoolBudget: {
      type: Number,
      min: 0,
      default: 0,
    },
    counterpartBudget: {
      type: Number,
      min: 0,
      default: 0,
    },
    counterpartSource: {
      type: String,
      trim: true,
      default: '',
    },
    disbursedAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    confirmedDisbursedAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    pendingDisbursementAmount: {
      type: Number,
      min: 0,
      default: 0,
    },
    disbursementCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    pendingConfirmCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    paymentStatus: {
      type: String,
      enum: PROJECT_PAYMENT_STATUSES,
      default: 'chua_chi',
      index: true,
    },
    summary: {
      type: String,
      trim: true,
      default: '',
    },
    keywords: {
      type: String,
      trim: true,
      default: '',
    },
    proposalWorkflow: {
      type: proposalWorkflowSchema,
      default: () => ({ stage: 'none' }),
    },
    isUnlockedByAdmin: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

projectSchema.plugin(auditAndSoftDeletePlugin);
// Chỉ mục kép chuẩn ESR (Equality -> Sort) cho lọc & phân trang quy mô lớn
projectSchema.index({ deletedAt: 1, unitId: 1, status: 1, createdAt: -1 });
projectSchema.index({ deletedAt: 1, recordCategory: 1, academicYear: 1, createdAt: -1 });
projectSchema.index({ deletedAt: 1, paymentStatus: 1, updatedAt: -1 });

projectSchema.pre('save', function preSave() {
  if (this.isModified('titleVi')) {
    this.titleNormalized = normalizeVietnamese(this.titleVi);
  }
  const leader = (this.members || []).find((m) => m.role === 'chu_nhiem');
  this.leaderNameNormalized = leader ? normalizeVietnamese(leader.fullName) : '';
});

export const Project = mongoose.model('Project', projectSchema);

