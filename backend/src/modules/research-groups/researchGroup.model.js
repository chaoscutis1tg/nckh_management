import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin, personSnapshotSchema } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const RESEARCH_GROUP_TYPES = ['nhom_tiem_nang', 'nhom_manh'];
export const RESEARCH_GROUP_STATUSES = ['dang_hoat_dong', 'tam_dung', 'ngung_hoat_dong'];

const researchGroupSchema = new mongoose.Schema(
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
    groupType: {
      type: String,
      enum: RESEARCH_GROUP_TYPES,
      default: 'nhom_tiem_nang',
      index: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    establishedYear: {
      type: Number,
      default: () => new Date().getFullYear(),
      index: true,
    },
    decisionNumber: {
      type: String,
      trim: true,
      default: '',
    },
    decisionDate: {
      type: Date,
      default: null,
    },
    // Thành viên nhóm: truong_nhom (đúng 01 người), thu_ky_nhom, thanh_vien_chu_chot, thanh_vien
    members: {
      type: [personSnapshotSchema],
      default: [],
    },
    leaderNameNormalized: {
      type: String,
      index: true,
      default: '',
    },
    researchDirections: {
      type: String,
      trim: true,
      default: '',
    },
    fiveYearPlan: {
      type: String,
      trim: true,
      default: '',
    },
    keyOutputsNote: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: RESEARCH_GROUP_STATUSES,
      default: 'dang_hoat_dong',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

researchGroupSchema.plugin(auditAndSoftDeletePlugin);
researchGroupSchema.index({ deletedAt: 1, groupType: 1, unitId: 1, status: 1, createdAt: -1 });

researchGroupSchema.pre('save', function preSave() {
  if (this.isModified('name')) {
    this.nameNormalized = normalizeVietnamese(this.name);
  }
  const leader = (this.members || []).find((m) => m.role === 'truong_nhom');
  this.leaderNameNormalized = leader ? normalizeVietnamese(leader.fullName) : '';
});

export const ResearchGroup = mongoose.model('ResearchGroup', researchGroupSchema);
