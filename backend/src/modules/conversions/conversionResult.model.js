import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { CONVERSION_PRODUCT_CATEGORIES } from './conversionRule.model.js';

const conversionResultSchema = new mongoose.Schema(
  {
    batchCode: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    academicYear: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    isLatestBatch: {
      type: Boolean,
      default: true,
      index: true,
    },
    // Thông tin nhân sự thụ hưởng giờ NCKH
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      default: null,
      index: true,
    },
    personCode: {
      type: String,
      trim: true,
      default: '',
    },
    personName: {
      type: String,
      required: true,
      trim: true,
    },
    personNameNormalized: {
      type: String,
      index: true,
    },
    academicDegree: {
      type: String,
      trim: true,
      default: '',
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
    contributorRole: {
      type: String,
      trim: true,
      default: 'thanh_vien',
    },
    isLeadContributor: {
      type: Boolean,
      default: false,
    },
    // Hồ sơ sản phẩm KHCN nguồn
    productCategory: {
      type: String,
      enum: CONVERSION_PRODUCT_CATEGORIES,
      required: true,
      index: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    sourceCode: {
      type: String,
      required: true,
      trim: true,
    },
    sourceTitle: {
      type: String,
      required: true,
      trim: true,
    },
    sourceTitleNormalized: {
      type: String,
      index: true,
    },
    sourceSubType: {
      type: String,
      trim: true,
      default: '',
    },
    // Liên kết bất biến tới phiên bản quy tắc quy đổi tại thời điểm chốt (UC12 & UC13)
    ruleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConversionRule',
      required: true,
      index: true,
    },
    ruleGroupCode: {
      type: String,
      required: true,
      trim: true,
    },
    ruleVersion: {
      type: Number,
      required: true,
    },
    ruleName: {
      type: String,
      required: true,
      trim: true,
    },
    productStandardPoints: {
      type: Number,
      required: true,
      min: 0,
    },
    productStandardHours: {
      type: Number,
      required: true,
      min: 0,
    },
    shareRatio: {
      type: Number,
      required: true,
      min: 0,
      max: 1,
    },
    convertedPoints: {
      type: Number,
      required: true,
      min: 0,
    },
    convertedHours: {
      type: Number,
      required: true,
      min: 0,
    },
    finalizedAt: {
      type: Date,
      default: () => new Date(),
    },
  },
  {
    timestamps: true,
  }
);

conversionResultSchema.plugin(auditAndSoftDeletePlugin);

// Chỉ mục kép chuẩn ESR (deletedAt đứng đầu) cho phân trang, lọc theo năm học, đơn vị & gom nhóm thống kê
conversionResultSchema.index({
  deletedAt: 1,
  isLatestBatch: 1,
  academicYear: 1,
  unitId: 1,
  convertedHours: -1,
});
conversionResultSchema.index({
  deletedAt: 1,
  isLatestBatch: 1,
  academicYear: 1,
  productCategory: 1,
  createdAt: -1,
});

conversionResultSchema.pre('save', function preSave() {
  if (this.isModified('personName')) {
    this.personNameNormalized = normalizeVietnamese(this.personName);
  }
  if (this.isModified('sourceTitle')) {
    this.sourceTitleNormalized = normalizeVietnamese(this.sourceTitle);
  }
});

export const ConversionResult = mongoose.model('ConversionResult', conversionResultSchema);
