import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin, personSnapshotSchema } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const IP_TYPES = [
  'sang_che',
  'giai_phap_huu_ich',
  'kieu_dang_cong_nghiep',
  'nhan_hieu',
  'quyen_tac_gia',
];

export const IP_STATUSES = [
  'da_nop_don',
  'chap_nhan_hop_le',
  'tham_dinh_noi_dung',
  'da_cap_bang',
  'tu_choi_huy',
];

const ipAssetSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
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
    ipType: {
      type: String,
      enum: IP_TYPES,
      required: true,
      index: true,
    },
    applicationNumber: {
      type: String,
      trim: true,
      default: '',
    },
    certificateNumber: {
      type: String,
      trim: true,
      default: '',
    },
    filingDate: {
      type: Date,
      default: null,
    },
    grantDate: {
      type: Date,
      default: null,
    },
    publishYear: {
      type: Number,
      default: () => new Date().getFullYear(),
      index: true,
    },
    ownerName: {
      type: String,
      trim: true,
      default: 'Trường Đại học Victoria Hòa Bình',
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    authors: {
      type: [personSnapshotSchema],
      default: [],
    },
    authorsNormalized: {
      type: String,
      index: true,
      default: '',
    },
    status: {
      type: String,
      enum: IP_STATUSES,
      default: 'da_nop_don',
      index: true,
    },
    summary: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

ipAssetSchema.plugin(auditAndSoftDeletePlugin);
ipAssetSchema.index({ deletedAt: 1, ipType: 1, status: 1, createdAt: -1 });
ipAssetSchema.index({ deletedAt: 1, unitId: 1, publishYear: -1 });

ipAssetSchema.pre('save', function preSave() {
  if (this.isModified('name')) {
    this.nameNormalized = normalizeVietnamese(this.name);
  }
  this.authorsNormalized = (this.authors || [])
    .map((a) => normalizeVietnamese(a.fullName))
    .filter(Boolean)
    .join(' ');
});

export const IpAsset = mongoose.model('IpAsset', ipAssetSchema);
