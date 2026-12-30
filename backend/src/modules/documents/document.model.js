import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const DOCUMENT_ISSUING_LEVELS = ['phong', 'truong', 'bo', 'nha_nuoc'];
export const DOCUMENT_CATEGORIES = [
  'quy_che',
  'quyet_dinh',
  'thong_tu',
  'nghi_dinh',
  'cong_van',
  'thong_bao',
  'huong_dan',
  'khac',
];
export const DOCUMENT_STATUSES = [
  'con_hieu_luc',
  'chua_hieu_luc',
  'het_hieu_luc',
  'bi_thay_the',
];

const documentSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    documentNumber: {
      type: String,
      required: true,
      trim: true,
      index: true, // Số hiệu văn bản: VD 27/2025/TT-BKHCN
    },
    title: {
      type: String,
      required: true,
      trim: true, // Trích yếu nội dung
    },
    titleNormalized: {
      type: String,
      index: true,
    },
    issuingLevel: {
      type: String,
      enum: DOCUMENT_ISSUING_LEVELS,
      required: true,
      index: true, // phong, truong, bo, nha_nuoc (F09)
    },
    documentCategory: {
      type: String,
      enum: DOCUMENT_CATEGORIES,
      default: 'quyet_dinh',
      index: true,
    },
    issuingAgency: {
      type: String,
      trim: true,
      default: 'Trường Đại học Victoria Hòa Bình',
    },
    signerName: {
      type: String,
      trim: true,
      default: '',
    },
    issuedDate: {
      type: Date,
      required: true,
    },
    issueYear: {
      type: Number,
      index: true,
    },
    effectiveDate: {
      type: Date,
      default: null,
    },
    expirationDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: 'con_hieu_luc',
      index: true,
    },
    replacedByNote: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

documentSchema.plugin(auditAndSoftDeletePlugin);
documentSchema.index({ deletedAt: 1, issuingLevel: 1, status: 1, issuedDate: -1, createdAt: -1 });

documentSchema.pre('save', function preSave() {
  if (this.isModified('title')) {
    this.titleNormalized = normalizeVietnamese(this.title);
  }
  if (this.issuedDate) {
    this.issueYear = new Date(this.issuedDate).getFullYear();
  } else if (!this.issueYear) {
    this.issueYear = new Date().getFullYear();
  }
});

export const OfficialDocument = mongoose.model('OfficialDocument', documentSchema);
