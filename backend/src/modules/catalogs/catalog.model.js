import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const CATALOG_TYPES = [
  'linh_vuc',
  'cap_quan_ly',
  'trang_thai_de_tai',
  'hoc_vi',
  'dinh_muc_gio',
  'phan_loai_tap_chi',
  'phan_loai_ky_yeu',
  'loai_shtt',
];

const catalogSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: CATALOG_TYPES,
      index: true,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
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
    sortOrder: {
      type: Number,
      default: 0,
    },
    numericValue: {
      type: Number,
      default: null, // Lưu số giờ định mức NCKH/năm cho nhóm 'dinh_muc_gio'
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

catalogSchema.plugin(auditAndSoftDeletePlugin);
catalogSchema.index({ type: 1, code: 1 }, { unique: true });

catalogSchema.pre('save', function preSave() {
  if (this.isModified('name')) {
    this.nameNormalized = normalizeVietnamese(this.name);
  }
});

export const Catalog = mongoose.model('Catalog', catalogSchema);
