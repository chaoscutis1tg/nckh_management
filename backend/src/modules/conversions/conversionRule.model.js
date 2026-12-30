import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const CONVERSION_PRODUCT_CATEGORIES = [
  'project',
  'student_project',
  'journal',
  'proceeding',
  'teaching_material',
  'ip_asset',
];

export const DISTRIBUTION_MODES = ['lead_bonus', 'equal_split'];

const conversionRuleSchema = new mongoose.Schema(
  {
    ruleGroupCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    previousVersionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConversionRule',
      default: null,
    },
    isLatest: {
      type: Boolean,
      default: true,
      index: true,
    },
    isLockedBySnapshot: {
      type: Boolean,
      default: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    nameNormalized: {
      type: String,
      index: true,
    },
    academicYear: {
      type: String,
      trim: true,
      default: 'ALL',
      index: true, // 'ALL' hoặc '2026-2027'
    },
    productCategory: {
      type: String,
      enum: CONVERSION_PRODUCT_CATEGORIES,
      required: true,
      index: true,
    },
    subTypeMatch: {
      type: String,
      trim: true,
      default: 'ALL', // Khớp cấp đề tài / phân loại Scopus Q1..Q4 / loại giáo trình / loại SHTT hoặc 'ALL'
    },
    standardPoints: {
      type: Number,
      required: true,
      min: 0,
      default: 1,
    },
    standardHours: {
      type: Number,
      required: true,
      min: 0,
      default: 100,
    },
    distributionMode: {
      type: String,
      enum: DISTRIBUTION_MODES,
      default: 'lead_bonus',
    },
    leadBonusPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 30, // Chủ nhiệm / Chủ biên / Tác giả chính hưởng 30% riêng + 70% chia đều toàn nhóm (tổng = 100%)
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

conversionRuleSchema.plugin(auditAndSoftDeletePlugin);

// Chỉ mục kép chuẩn ESR (deletedAt đứng đầu) + Ràng buộc duy nhất theo Mã nhóm quy tắc & Phiên bản
conversionRuleSchema.index({ ruleGroupCode: 1, version: 1 }, { unique: true });
conversionRuleSchema.index({
  deletedAt: 1,
  isLatest: 1,
  productCategory: 1,
  academicYear: 1,
  createdAt: -1,
});

conversionRuleSchema.pre('save', function preSave() {
  if (this.isModified('name')) {
    this.nameNormalized = normalizeVietnamese(this.name);
  }
});

export const ConversionRule = mongoose.model('ConversionRule', conversionRuleSchema);
