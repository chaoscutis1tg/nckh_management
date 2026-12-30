import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin, personSnapshotSchema } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const EVENT_TYPES = ['trien_lam', 'hoi_thao', 'hoi_nghi', 'toa_dam'];
export const EVENT_STATUSES = ['ke_hoach', 'dang_dien_ra', 'da_ket_thuc', 'huy_bo'];

const eventSchema = new mongoose.Schema(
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
    eventType: {
      type: String,
      enum: EVENT_TYPES,
      default: 'trien_lam',
      index: true,
    },
    level: {
      type: String,
      trim: true,
      default: 'Cấp Trường',
      index: true,
    },
    organizer: {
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
    eventYear: {
      type: Number,
      default: () => new Date().getFullYear(),
      index: true,
    },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    location: { type: String, trim: true, default: '' },
    participants: {
      type: [personSnapshotSchema],
      default: [],
    },
    exhibitedProducts: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: EVENT_STATUSES,
      default: 'da_ket_thuc',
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

eventSchema.plugin(auditAndSoftDeletePlugin);
eventSchema.index({ deletedAt: 1, eventType: 1, eventYear: -1, createdAt: -1 });

eventSchema.pre('save', function preSave() {
  if (this.isModified('name')) {
    this.nameNormalized = normalizeVietnamese(this.name);
  }
});

export const Event = mongoose.model('Event', eventSchema);
