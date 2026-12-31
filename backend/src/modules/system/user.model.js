import mongoose from 'mongoose';
import { ROLES } from '../../config/permissions.js';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const PROFILE_BANNER_PRESETS = [
  'royal_indigo',
  'emerald_aurora',
  'sunset_amber',
  'violet_nebula',
  'ocean_teal',
  'crimson_rose',
  'slate_executive',
  'custom',
];

const bankInfoSchema = new mongoose.Schema(
  {
    bankName: { type: String, trim: true, default: '' },
    accountNumber: { type: String, trim: true, default: '' },
    accountHolder: { type: String, trim: true, default: '' },
    branch: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    fullNameNormalized: {
      type: String,
      index: true,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.STAFF,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
    },
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Person',
      default: null,
    },
    // Cá nhân hóa Hồ sơ kiểu Discord (Ảnh đại diện, Màu bìa, Chức danh, Tiểu sử, Liên hệ, Học thuật & Ngân hàng nhận giải ngân)
    avatarUrl: {
      type: String,
      trim: true,
      default: '',
    },
    avatarStoredPath: {
      type: String,
      trim: true,
      default: '',
    },
    avatarMimeType: {
      type: String,
      trim: true,
      default: '',
    },
    bannerPreset: {
      type: String,
      enum: PROFILE_BANNER_PRESETS,
      default: 'royal_indigo',
    },
    bannerCustomColor: {
      type: String,
      trim: true,
      default: '#2B3B96',
    },
    positionTitle: {
      type: String,
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    orcid: {
      type: String,
      trim: true,
      default: '',
    },
    googleScholarUrl: {
      type: String,
      trim: true,
      default: '',
    },
    scopusId: {
      type: String,
      trim: true,
      default: '',
    },
    bankInfo: {
      type: bankInfoSchema,
      default: () => ({}),
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockedUntil: {
      type: Date,
      default: null,
    },
    sessionVersion: {
      type: Number,
      default: 1,
    },
    // Lưu mã xác thực OTP đặt lại mật khẩu (băm SHA-256, tự hết hạn sau 10 phút, ẩn khỏi mọi truy vấn thông thường)
    resetPasswordOtpHash: {
      type: String,
      default: '',
      select: false,
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    resetPasswordAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    resetPasswordSentAt: {
      type: Date,
      default: null,
      select: false,
    },
    // Lưu vết thông báo đã đọc & thông báo ghim đã xác nhận để không bao giờ bỏ sót cảnh báo quan trọng
    readNotificationKeys: {
      type: [String],
      default: () => [],
    },
    dismissedAnnouncementKey: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

userSchema.plugin(auditAndSoftDeletePlugin);
userSchema.index({ deletedAt: 1, email: 1 });
userSchema.index({ deletedAt: 1, personId: 1 });
userSchema.index({ deletedAt: 1, role: 1, isActive: 1 });

userSchema.pre('save', function preSave() {
  if (this.isModified('fullName')) {
    this.fullNameNormalized = normalizeVietnamese(this.fullName);
  }
});

export const User = mongoose.model('User', userSchema);
