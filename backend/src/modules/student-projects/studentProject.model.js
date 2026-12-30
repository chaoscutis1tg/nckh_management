import mongoose from 'mongoose';
import { PROJECT_STATUSES } from '../../config/constants.js';
import {
  auditAndSoftDeletePlugin,
  councilEvaluationSchema,
  personSnapshotSchema,
  proposalWorkflowSchema,
} from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const STUDENT_PROJECT_TYPES = ['de_tai_nckh', 'khoi_nghiep', 'khac'];
export const SCHOOL_AWARD_LEVELS = ['', 'nhat', 'nhi', 'ba', 'khuyen_khich', 'khong_dat'];
export const EXTERNAL_AWARD_LEVELS = ['', 'nhat', 'nhi', 'ba', 'khuyen_khich', 'khong_dat', 'khong_tham_du'];
export const STUDENT_PAYMENT_STATUSES = [
  'khong_kinh_phi',
  'chua_chi',
  'cho_duyet_chi',
  'dang_giai_ngan',
  'cho_xac_nhan',
  'da_chi_du',
];

const studentMemberSchema = new mongoose.Schema(
  {
    personId: { type: mongoose.Schema.Types.ObjectId, ref: 'Person', default: null },
    fullName: { type: String, required: true, trim: true },
    code: { type: String, trim: true, default: '' },
    studentClass: { type: String, trim: true, default: '' },
    cohort: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    role: { type: String, enum: ['chu_nhiem', 'thanh_vien'], default: 'thanh_vien' },
  },
  { _id: false }
);

const studentProjectSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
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
    field: {
      type: String,
      trim: true,
      default: '',
    },
    projectType: {
      type: String,
      enum: STUDENT_PROJECT_TYPES,
      default: 'de_tai_nckh',
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'dang_thuc_hien',
      index: true,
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
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    members: {
      type: [studentMemberSchema],
      default: [],
    },
    leaderNameNormalized: {
      type: String,
      index: true,
      default: '',
    },
    supervisors: {
      type: [personSnapshotSchema],
      default: [],
    },
    councilEvaluation: {
      type: councilEvaluationSchema,
      default: () => ({}),
    },
    awards: {
      schoolAward: { type: String, enum: SCHOOL_AWARD_LEVELS, default: '' },
      ministryAward: { type: String, enum: EXTERNAL_AWARD_LEVELS, default: '' },
      eurekaAward: { type: String, enum: EXTERNAL_AWARD_LEVELS, default: '' },
      otherAward: { type: String, trim: true, default: '' },
    },
    outputsText: {
      type: String,
      trim: true,
      default: '',
    },
    budget: {
      type: Number,
      min: 0,
      default: 0,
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
      enum: STUDENT_PAYMENT_STATUSES,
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

studentProjectSchema.plugin(auditAndSoftDeletePlugin);
studentProjectSchema.index({ deletedAt: 1, unitId: 1, status: 1, createdAt: -1 });
studentProjectSchema.index({ deletedAt: 1, academicYear: 1, createdAt: -1 });
studentProjectSchema.index({ deletedAt: 1, paymentStatus: 1, updatedAt: -1 });

studentProjectSchema.pre('save', function preSave() {
  if (this.isModified('titleVi')) {
    this.titleNormalized = normalizeVietnamese(this.titleVi);
  }
  const leader = (this.members || []).find((m) => m.role === 'chu_nhiem');
  this.leaderNameNormalized = leader ? normalizeVietnamese(leader.fullName) : '';
});

export const StudentProject = mongoose.model('StudentProject', studentProjectSchema);

